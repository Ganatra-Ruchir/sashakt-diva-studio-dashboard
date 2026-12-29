'use strict';
// Match batch master name_key without stripping Gujarati/Hindi (or other Unicode) letters.
// Only internal SQL identifiers/expressions are passed here, never request parameters.
function batchMatches(column,param){
 const norm=x=>"lower(regexp_replace(btrim(coalesce("+x+",'Unassigned')),'[[:space:]_-]+','','g'))";
 return "("+param+"::text IS NULL OR "+norm(column)+"="+norm(param+"::text")+")";
}
module.exports={batchMatches};
