'use strict';
/** Publish only the reviewed public assets. Server source, env files and QA are never copied. */
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..'), destination=path.join(root,'public');
const assets=['about.html','privacy.html','terms.html','app/install.html','batch-filters.js','batch-management.js','daily-monitor.js','daily-monitor.css','legacy-admin-theme.css','erp-core.js','erp-ui.js','login-design.css','manager-design.css','manager-entry-window.js','mobile-icon-192.png','mobile-icon-512.png','mobile-install.js','mobile-sw.js','mobile.css','mobile.html','mobile.webmanifest','purpose-selectors.css','purpose-selectors.js','ux-audit.css','ux-audit.js','work-order-flow.js','workspace-mobile.css','workspace-mobile.js'];
for(const file of assets){const target=path.join(destination,file); fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,file),target)}
fs.mkdirSync(path.join(destination,'legacy'),{recursive:true});fs.copyFileSync(path.join(root,'index.html'),path.join(destination,'legacy','index.html'));
