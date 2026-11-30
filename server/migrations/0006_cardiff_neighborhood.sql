UPDATE units SET data=json_set(data,'$.neighborhood','Cardiff by the Sea')
WHERE json_extract(data,'$.city')='San Diego'
AND lower(replace(trim(json_extract(data,'$.neighborhood')),'-',' ')) IN ('cardiff','cardiff by the sea');
UPDATE review_candidates SET data=json_set(data,'$.unit.neighborhood','Cardiff by the Sea')
WHERE json_extract(data,'$.unit.city')='San Diego'
AND lower(replace(trim(json_extract(data,'$.unit.neighborhood')),'-',' ')) IN ('cardiff','cardiff by the sea');
