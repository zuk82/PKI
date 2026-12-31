-- Emergency interlock. Only on the dedicated pilot database after authorization.
INSERT INTO pilot(id,first_day,credential,enabled) VALUES(1,'','',0)
ON CONFLICT(id) DO UPDATE SET enabled=0;
