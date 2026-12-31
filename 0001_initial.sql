CREATE TABLE applications (
 id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE, branch TEXT NOT NULL,
 experience TEXT NOT NULL, motivation TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 decided_at TEXT, decision_note TEXT
);
CREATE UNIQUE INDEX active_application ON applications(username COLLATE NOCASE) WHERE status IN ('pending','approved');
CREATE TABLE personnel (
 id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, branch TEXT NOT NULL,
 rank INTEGER NOT NULL CHECK(rank BETWEEN 0 AND 21),
 joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 application_id TEXT UNIQUE REFERENCES applications(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX single_general_of_army ON personnel(rank) WHERE rank=0;
CREATE TABLE promotions (
 id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
 old_rank INTEGER NOT NULL CHECK(old_rank BETWEEN 0 AND 21),
 new_rank INTEGER NOT NULL CHECK(new_rank BETWEEN 0 AND 21 AND new_rank < old_rank),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 2000),
 leadership_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(leadership_confirmed IN (0,1)),
 promoted_by TEXT NOT NULL DEFAULT 'Owner',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TRIGGER approve_member AFTER UPDATE OF status ON applications
 WHEN OLD.status='pending' AND NEW.status='approved'
 BEGIN INSERT INTO personnel(id,username,branch,rank,application_id) VALUES(NEW.id,NEW.username,NEW.branch,21,NEW.id); END;
CREATE TRIGGER promotion_guard BEFORE INSERT ON promotions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM personnel WHERE id=NEW.member_id AND rank=NEW.old_rank) THEN RAISE(ABORT,'Rank changed; reload roster') END;
 SELECT CASE WHEN NEW.old_rank>4 AND NEW.new_rank<=4 AND NEW.leadership_confirmed<>1 THEN RAISE(ABORT,'Leadership approval required') END;
END;
CREATE TRIGGER apply_promotion AFTER INSERT ON promotions BEGIN
 UPDATE personnel SET rank=NEW.new_rank WHERE id=NEW.member_id;
END;
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE login_limits(key TEXT PRIMARY KEY, window INTEGER NOT NULL, attempts INTEGER NOT NULL);
