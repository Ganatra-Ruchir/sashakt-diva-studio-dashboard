#!/usr/bin/env python3
"""Encrypted PostgreSQL backup. Never print credentials, raw rows, archive contents or access tokens."""
import datetime as dt, hashlib, json, os, pathlib, re, subprocess, tempfile
import urllib.request, urllib.parse, urllib.error
from zoneinfo import ZoneInfo

FOLDER = os.environ.get("DIVA_BACKUP_DRIVE_FOLDER_ID", "")
ACCOUNT = "elixir.giftinglives@gmail.com"
DRIVE = "https://www.googleapis.com/drive/v3/"
UPLOAD = "https://www.googleapis.com/upload/drive/v3/files"
IMAGE = "postgres:18"
CHUNK = 8 * 1024 * 1024

def require(ok, code):
    if not ok:
        raise RuntimeError(code)

def digest(path, alg="sha256"):
    h = hashlib.new(alg)
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(CHUNK), b""):
            h.update(block)
    return h.hexdigest()

def execute(args, **kwargs):
    # No subprocess output containing database values is printed, even on failure.
    p = subprocess.run(args, stderr=subprocess.PIPE, **kwargs)
    require(p.returncode == 0, "BACKUP_COMMAND_FAILED")
    return p

def validate_source(uri, expected_host):
    u = urllib.parse.urlsplit(uri)
    require(u.scheme in ("postgres", "postgresql") and u.hostname == expected_host
            and u.hostname.endswith(".neon.tech") and "-pooler" not in u.hostname,
            "BACKUP_SOURCE")
    q = urllib.parse.parse_qs(u.query)
    require(q.get("sslmode") == ["verify-full"] and q.get("sslrootcert") == ["system"],
            "BACKUP_TLS")
    require(not u.fragment and not any(k in q for k in ("host", "hostaddr", "service", "options")), "BACKUP_URI")

def dump(uri, destination, fixture=False):
    if fixture:
        require(uri == "postgresql://diva_fixture:fixture-only@127.0.0.1:5432/diva_checkpoint1", "FIXTURE_SOURCE")
    else:
        validate_source(uri, os.environ["DIVA_BACKUP_DB_HOST"])
    u = urllib.parse.urlsplit(uri)
    pg = {
        "PGHOST":u.hostname, "PGPORT":str(u.port or 5432),
        "PGDATABASE":urllib.parse.unquote(u.path.lstrip("/")),
        "PGUSER":urllib.parse.unquote(u.username or ""),
        "PGPASSWORD":urllib.parse.unquote(u.password or ""),
        "PGSSLMODE":"disable" if fixture else "verify-full",
        "PGCONNECT_TIMEOUT":"10",
    }
    if not fixture:
        pg["PGSSLROOTCERT"]="system"
        pg["PGCHANNELBINDING"]="require"
    require(all(pg.values()), "BACKUP_CONNECTION")
    env = {**os.environ, **pg}
    # Credentials travel through the process environment, never through arguments or output.
    with open(destination, "wb") as f:
        execute(["docker", "run", "--rm", "--network", "host", *[arg for k in pg for arg in ("-e",k)], IMAGE,
                 "pg_dump", "--format=custom", "--compress=6", "--no-owner", "--no-acl",
                 "--exclude-table-data=public.sessions", "--exclude-table-data=public.login_attempts",
                 "--lock-wait-timeout=15s"], env=env, stdout=f)
    require(destination.stat().st_size > 0, "EMPTY_DUMP")
    # Verify the archive can be parsed without displaying its contents.
    with open(destination, "rb") as f:
        execute(["docker", "run", "--rm", "-i", IMAGE, "pg_restore", "--list"], stdin=f, stdout=subprocess.DEVNULL)

def encrypt(source, destination, recipient):
    require(re.fullmatch(r"age1[0-9a-z]{50,80}", recipient), "BACKUP_RECIPIENT")
    execute(["age", "-r", recipient, "-o", str(destination), str(source)], stdout=subprocess.DEVNULL)
    require(destination.stat().st_size > 0, "ENCRYPTION_FAILED")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(NoRedirect())

def http(url, method="GET", headers=None, body=None, allow=()):
    require(urllib.parse.urlsplit(url).scheme == "https", "HTTP_SCHEME")
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        return opener.open(req, timeout=90)
    except urllib.error.HTTPError as e:
        if e.code in allow:
            return e
        raise RuntimeError("DRIVE_HTTP_" + str(e.code)) from None
    except Exception:
        raise RuntimeError("DRIVE_TRANSPORT") from None

def read_json(response):
    with response:
        return json.load(response)

def token():
    env = os.environ
    body = urllib.parse.urlencode({
        "client_id": env["DIVA_BACKUP_GOOGLE_CLIENT_ID"],
        "client_secret": env["DIVA_BACKUP_GOOGLE_CLIENT_SECRET"],
        "refresh_token": env["DIVA_BACKUP_GOOGLE_REFRESH_TOKEN"],
        "grant_type": "refresh_token"
    }).encode()
    r = read_json(http("https://oauth2.googleapis.com/token", "POST", {"Content-Type":"application/x-www-form-urlencoded"}, body))
    require(isinstance(r.get("access_token"), str), "DRIVE_TOKEN")
    return r["access_token"]

def get(auth, path, params):
    return read_json(http(DRIVE + path + "?" + urllib.parse.urlencode(params), headers={"Authorization":"Bearer " + auth}))

def verify_private(meta, is_folder=False):
    require(meta.get("trashed") is not True and meta.get("shared") is False, "DRIVE_SHARING")
    require(meta.get("owners") and all(x.get("emailAddress") == ACCOUNT for x in meta["owners"]), "DRIVE_OWNER")
    perms = meta.get("permissions") or []
    require(len(perms) == 1 and perms[0].get("role") == "owner"
            and perms[0].get("emailAddress") == ACCOUNT, "DRIVE_PERMISSIONS")
    if is_folder:
        require(meta.get("mimeType") == "application/vnd.google-apps.folder" and meta.get("capabilities",{}).get("canAddChildren"), "DRIVE_FOLDER")
    else:
        require(meta.get("parents") == [FOLDER] and meta.get("mimeType") == "application/octet-stream", "DRIVE_FILE")

FIELDS = "id,name,mimeType,size,sha256Checksum,md5Checksum,shared,trashed,parents,owners(emailAddress),permissions(type,role,emailAddress),capabilities(canAddChildren),appProperties"
def check_destination(auth):
    about = get(auth, "about", {"fields":"user(emailAddress),storageQuota(limit,usage,usageInDrive)"})
    require(about.get("user",{}).get("emailAddress") == ACCOUNT, "DRIVE_ACCOUNT")
    meta = get(auth, "files/" + FOLDER, {"fields":FIELDS})
    verify_private(meta, True)
    return about.get("storageQuota", {})

def verify_remote(auth, file_id, expected_sha, expected_size):
    meta = get(auth, "files/" + file_id, {"fields":FIELDS})
    verify_private(meta)
    require(int(meta.get("size",0)) == expected_size and meta.get("appProperties",{}).get("sha256") == expected_sha, "BACKUP_METADATA")
    if meta.get("sha256Checksum"):
        require(meta["sha256Checksum"] == expected_sha, "BACKUP_CHECKSUM")
    # Independent remote byte readback; a metadata-only check does not count as verification.
    h = hashlib.sha256(); n = 0
    with http(DRIVE + "files/" + file_id + "?alt=media", headers={"Authorization":"Bearer "+auth}) as response:
        for chunk in iter(lambda: response.read(CHUNK), b""):
            n += len(chunk); h.update(chunk)
            require(n <= expected_size, "BACKUP_SIZE")
    require(n == expected_size and h.hexdigest() == expected_sha, "BACKUP_READBACK")
    return meta

def existing(auth, name):
    r = get(auth, "files", {"q":f"'{FOLDER}' in parents and trashed = false and name = '{name}'",
                            "fields":"nextPageToken,files(" + FIELDS + ")", "pageSize":100})
    require(not r.get("nextPageToken") and len(r.get("files",[])) <= 1, "BACKUP_DUPLICATE")
    return (r.get("files") or [None])[0]

def upload(auth, archive, name):
    sha = digest(archive); size = archive.stat().st_size
    meta = {"name":name,"parents":[FOLDER],"mimeType":"application/octet-stream",
            "appProperties":{"sha256":sha,"format":"postgres-custom-age-v1"}}
    ids = get(auth, "files/generateIds", {"count":1,"space":"drive","type":"files"})
    require(len(ids.get("ids",[])) == 1, "DRIVE_FILE_ID")
    meta["id"] = ids["ids"][0]
    with http(UPLOAD+"?uploadType=resumable&fields=id", "POST", {
        "Authorization":"Bearer "+auth, "Content-Type":"application/json; charset=UTF-8",
        "X-Upload-Content-Type":"application/octet-stream","X-Upload-Content-Length":str(size)
    }, json.dumps(meta).encode()) as response:
        session = response.headers.get("Location", "")
    u = urllib.parse.urlsplit(session)
    require(u.scheme == "https" and u.hostname in ("www.googleapis.com","upload.googleapis.com"), "UPLOAD_SESSION")
    offset=0
    try:
        with open(archive, "rb") as f:
            while offset < size:
                chunk=f.read(CHUNK); end=offset+len(chunk)-1
                with http(session, "PUT", {"Authorization":"Bearer "+auth,
                          "Content-Type":"application/octet-stream","Content-Length":str(len(chunk)),
                          "Content-Range":f"bytes {offset}-{end}/{size}"},chunk,allow=(308,)) as response:
                    if end+1 < size:
                        require(response.status == 308 and response.headers.get("Range") == f"bytes=0-{end}", "UPLOAD_OFFSET")
                    else:
                        require(response.status in (200,201) and json.load(response).get("id") == meta["id"], "UPLOAD_ACK")
                offset=end+1
    except Exception:
        # Only read the same preallocated file ID; never create a second file after uncertain upload.
        return verify_remote(auth,meta["id"],sha,size)
    return verify_remote(auth,meta["id"],sha,size)

def main():
    require(re.fullmatch(r"[A-Za-z0-9_-]{15,128}", FOLDER), "BACKUP_FOLDER_CONFIG")
    auth=token(); quota=check_destination(auth)
    date=dt.datetime.now(ZoneInfo("Asia/Kolkata")).date().isoformat()
    name="diva-erp-"+date+".pgdump.age"
    prior=existing(auth,name)
    if prior:
        p=prior.get("appProperties",{}); require(p.get("format")=="postgres-custom-age-v1" and re.fullmatch(r"[0-9a-f]{64}",p.get("sha256","")), "BACKUP_EXISTING")
        verify_remote(auth,prior["id"],p["sha256"],int(prior["size"]))
        print("BACKUP_VERIFIED_EXISTING",date);return
    with tempfile.TemporaryDirectory(prefix="diva-backup-") as temp:
        os.chmod(temp,0o700)
        raw=pathlib.Path(temp)/"database.dump"; encrypted=pathlib.Path(temp)/"database.dump.age"
        dump(os.environ["DIVA_BACKUP_DATABASE_URL"],raw)
        encrypt(raw,encrypted,os.environ["DIVA_BACKUP_AGE_RECIPIENT"])
        raw.unlink()
        if quota.get("limit"): require(int(quota["limit"])-int(quota.get("usage",0)) > encrypted.stat().st_size,"DRIVE_QUOTA")
        saved=upload(auth,encrypted,name)
        print("BACKUP_VERIFIED",date,"bytes",saved["size"])

if __name__=="__main__":
    try:
        main()
    except Exception as e:
        # Explicit allowlist: errors must not leak exception messages with user info or tokens.
        code=str(e)
        print("BACKUP_FAILED",code if re.fullmatch(r"[A-Z0-9_]{1,80}",code) else "UNCLASSIFIED")
        raise SystemExit(1)
