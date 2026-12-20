CREATE TRIGGER career_state_backup BEFORE UPDATE ON career_state
BEGIN
  INSERT OR IGNORE INTO career_backups(revision,payload,updated_at)
  VALUES (OLD.revision,OLD.payload,OLD.updated_at);
END;
