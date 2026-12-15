-- Retain update history, notes and likes; clear retired current statuses.
UPDATE units SET data=json_set(data,'$.status','') WHERE json_extract(data,'$.status') IN ('Saved','Tour scheduled','Toured','Passed');
UPDATE review_candidates SET data=json_set(data,'$.unit.status','') WHERE json_extract(data,'$.unit.status') IN ('Saved','Tour scheduled','Toured','Passed');
