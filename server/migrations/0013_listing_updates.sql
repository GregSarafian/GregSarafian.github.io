-- Existing notes have no reliable authored time. Keep them as earlier entries.
UPDATE units SET data=json_set(data,'$.updates',json(coalesce((
 SELECT json_group_array(json_object('id','legacy-'||units.id||'-'||key,'type','note','author',key,'text',value,'createdAt',NULL))
 FROM json_each(json_extract(units.data,'$.notesBy')) WHERE trim(value)<>''
),'[]'))) WHERE json_extract(data,'$.updates') IS NULL;
