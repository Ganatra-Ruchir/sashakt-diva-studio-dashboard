'use strict';
const assert=require('node:assert/strict');
const report=require('../lib/report-xlsx.js'),Excel=require('exceljs');
(async()=>{
 const details={official:[{studio:'QA Studio',batch:'B7',beneficiary_key:'QA-001',beneficiary:'Synthetic Beneficiary',month:'2026-12-01',vendor:'QA Vendor',product:'Bag',income:'125.50'}],production:[],assignments:[],self:[],verification:[],unallocated:[],ambiguous:[],payments:[],balances:[]};
 const encoded=await report({start:'2026-12-01',end:'2026-12-31',details,legacy:[]});
 const bytes=Buffer.from(encoded,'base64');assert.equal(bytes.subarray(0,2).toString(),'PK');
 const w=new Excel.Workbook();await w.xlsx.load(bytes);assert.ok(w.getWorksheet('Read me'));
 const x=w.getWorksheet('Live verified QA Studio');assert.ok(x);assert.equal(x.getCell('C5').value,125.5);assert.ok(w.getWorksheet('Production income'));
 console.log('XLSX round-trip and amount PASS; worksheets='+w.worksheets.length);
})().catch(e=>{console.error(e.message);process.exit(1)});
