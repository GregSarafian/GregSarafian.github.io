UPDATE units SET data=json_set(data,'$.status','') WHERE json_extract(data,'$.status')='Saved';
UPDATE units SET data=json_set(data,'$.status','Toured') WHERE json_extract(data,'$.status')='Tour scheduled';
UPDATE review_candidates SET data=json_set(data,'$.unit.status','') WHERE json_extract(data,'$.unit.status')='Saved';
UPDATE review_candidates SET data=json_set(data,'$.unit.status','Toured') WHERE json_extract(data,'$.unit.status')='Tour scheduled';
