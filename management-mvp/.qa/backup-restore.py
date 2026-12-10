#!/usr/bin/env python3
import sys, os, tempfile, pathlib, subprocess
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"ops"))
import drive_backup as b
SRC="postgresql://diva_fixture:fixture-only@127.0.0.1:5432/diva_checkpoint1"
DST="postgresql://diva_fixture:fixture-only@127.0.0.1:5432/diva_restore_fixture"
def sql(db, query):
    p=b.execute(["docker","run","--rm","--network","host",b.IMAGE,"psql",db,"-X","-A","-t","-v","ON_ERROR_STOP=1","-c",query],stdout=subprocess.PIPE)
    return p.stdout.decode().strip()
with tempfile.TemporaryDirectory() as t:
    p=pathlib.Path(t);raw=p/"dump";encrypted=p/"dump.age";restored=p/"restored";key=p/"age.key"
    # Only synthetic database, never production credentials.
    b.dump(SRC,raw,fixture=True)
    b.execute(["age-keygen","-o",str(key)],stdout=subprocess.DEVNULL)
    pub=b.execute(["age-keygen","-y",str(key)],stdout=subprocess.PIPE).stdout.decode().strip()
    b.encrypt(raw,encrypted,pub)
    assert raw.read_bytes()[:5]==b"PGDMP"
    assert not encrypted.read_bytes().startswith(b"PGDMP")
    b.execute(["age","-d","-i",str(key),"-o",str(restored),str(encrypted)],stdout=subprocess.DEVNULL)
    assert b.digest(raw)==b.digest(restored)
    print("BACKUP PASS encryption and authenticated decryption")
    sql(SRC,"CREATE DATABASE diva_restore_fixture")
    with restored.open("rb") as f:
        b.execute(["docker","run","--rm","--network","host","-i",b.IMAGE,"pg_restore","--exit-on-error","--no-owner","--no-acl","--dbname="+DST],stdin=f,stdout=subprocess.DEVNULL)
    for table in ["studios","beneficiaries","attendance","studio_work_orders","studio_work_assignments","studio_work_progress","allocations","app_users","diva_reliability.work_assignment_events","diva_reliability.sync_jobs"]:
        q="SELECT count(*) FROM "+table
        assert sql(SRC,q)==sql(DST,q),table
    assert sql(DST,"SELECT count(*) FROM sessions")=="0"
    assert sql(DST,"SELECT count(*) FROM login_attempts")=="0"
    assert sql(DST,"SELECT count(*) FROM diva_reliability.assignment_reconciliation")=="0"
    assert sql(SRC,"SELECT coalesce(sum(work_value),0) FROM diva_reliability.work_assignment_events")==sql(DST,"SELECT coalesce(sum(work_value),0) FROM diva_reliability.work_assignment_events")
    print("BACKUP PASS real PostgreSQL dump, restore, record counts, ledger and transient-session exclusions")
    damaged=p/"damaged.age";data=bytearray(encrypted.read_bytes());data[-10]^=1;damaged.write_bytes(data)
    r=subprocess.run(["age","-d","-i",str(key),str(damaged)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    assert r.returncode!=0
    print("BACKUP PASS damaged ciphertext rejected")
    try:b.dump("postgresql://invalid.invalid/a",p/"invalid",fixture=True)
    except RuntimeError as e:assert str(e)=="FIXTURE_SOURCE"
    else:raise AssertionError("unsafe fixture source")
    print("BACKUP PASS unsafe source blocked")
    print("BACKUP_TOTAL 4 passed; local synthetic restore, no Drive upload")
