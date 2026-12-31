SELECT first_day,enabled,resume_ms FROM pilot WHERE id=1;
SELECT kind,day,started_ms FROM operation WHERE id=1;
SELECT day,state,prior,award,latest,claimed_ms FROM daily ORDER BY day;
