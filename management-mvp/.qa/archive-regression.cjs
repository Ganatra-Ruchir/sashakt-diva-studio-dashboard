'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),archiver=require('archiver'),Excel=require('exceljs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diva-archive-'));
 fs.writeFileSync(path.join(dir,'a.txt'),'QA only');
 const out=fs.createWriteStream(path.join(dir,'qa.zip'));const arc=archiver('zip');
 const done=new Promise((resolve,reject)=>{out.on('close',resolve);arc.on('error',reject);out.on('error',reject)});
 arc.pipe(out);arc.glob('*.txt',{cwd:dir});await arc.finalize();await done;
 assert.ok(arc.pointer()>0);
 const filename=path.join(dir,'qa.xlsx');
 const wb=new Excel.stream.xlsx.WorkbookWriter({filename});
 const ws=wb.addWorksheet('QA');ws.addRow(['sample',125.5]).commit();ws.commit();await wb.commit();
 const r=new Excel.Workbook();await r.xlsx.readFile(filename);
 assert.equal(r.getWorksheet('QA').getCell('B1').value,125.5);
 console.log('ARCHIVE GLOB AND STREAMING XLSX PASS');
})().catch(e=>{console.error(e.message);process.exit(1)});
