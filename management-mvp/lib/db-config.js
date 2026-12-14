'use strict';
// Explicit full certificate and hostname verification, independent of future pg defaults.
function verifiedConnectionString(value=process.env.DATABASE_URL){
  if(typeof value!=='string'||!value.trim())throw new Error('Database not configured');
  const uri=new URL(value);
  if(!['postgres:','postgresql:'].includes(uri.protocol)||!uri.hostname)throw new Error('Invalid database configuration');
  uri.searchParams.set('sslmode','verify-full');
  return uri.toString();
}
module.exports={verifiedConnectionString};
