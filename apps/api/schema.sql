REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE TABLE members(tenant uuid NOT NULL,actor uuid NOT NULL,role text NOT NULL CHECK(role IN ('Admin','Buchhaltung','Freigabe','Lohn','Lesen')),active boolean NOT NULL DEFAULT true, PRIMARY KEY(tenant,actor));
CREATE TABLE clients(tenant uuid NOT NULL,id integer NOT NULL CHECK(id>0),name text NOT NULL CHECK(name=btrim(name) AND length(name) BETWEEN 1 AND 100 AND position('/' in name)=0),PRIMARY KEY(tenant,id),UNIQUE(tenant,name));
CREATE TABLE assignments(tenant uuid NOT NULL,actor uuid NOT NULL,client integer NOT NULL,PRIMARY KEY(tenant,actor,client),FOREIGN KEY(tenant,actor) REFERENCES members,FOREIGN KEY(tenant,client) REFERENCES clients);
CREATE FUNCTION office() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.tid',true),'')::uuid$$;
CREATE FUNCTION principal() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.oid',true),'')::uuid$$;
CREATE TABLE invoices(tenant uuid DEFAULT office(),client int NOT NULL,id int NOT NULL,payload jsonb NOT NULL,PRIMARY KEY(tenant,id),FOREIGN KEY(tenant,client) REFERENCES clients);
CREATE TABLE tasks(tenant uuid DEFAULT office(),client int NOT NULL,id bigint generated always as identity,name text NOT NULL,due date NOT NULL,PRIMARY KEY(tenant,id),FOREIGN KEY(tenant,client) REFERENCES clients);
CREATE TABLE operations(tenant uuid DEFAULT office(),client int NOT NULL,key text NOT NULL,value text NOT NULL,PRIMARY KEY(tenant,client,key),FOREIGN KEY(tenant,client) REFERENCES clients);
CREATE TABLE audit(tenant uuid DEFAULT office() NOT NULL,client int NOT NULL,actor uuid DEFAULT principal() NOT NULL,id bigint generated always as identity primary key,created timestamptz default now(),event text not null,evidence jsonb not null,foreign key(tenant,client) references clients);
CREATE POLICY self ON members FOR SELECT USING(tenant=office() AND actor=principal() AND active);
CREATE POLICY mine ON assignments FOR SELECT USING(tenant=office() AND actor=principal() AND EXISTS(SELECT FROM members));
CREATE POLICY assigned ON clients FOR SELECT USING(tenant=office() AND id IN(SELECT client FROM assignments));
DO $$
DECLARE t text;
BEGIN
FOREACH t IN ARRAY ARRAY['members','assignments','clients','invoices','tasks','operations','audit'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
END LOOP;
FOREACH t IN ARRAY ARRAY['invoices','tasks','operations','audit'] LOOP
 EXECUTE format('CREATE POLICY boundary ON %I AS RESTRICTIVE FOR ALL USING(tenant=office() AND client IN(SELECT id FROM clients)) WITH CHECK(tenant=office() AND client IN(SELECT id FROM clients))',t);
END LOOP;
END $$;
CREATE FUNCTION permitted(roles text[]) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT FROM members WHERE role=ANY(roles) OR role='Admin')$$;
CREATE POLICY read_fibu ON invoices FOR SELECT USING(permitted('{Buchhaltung,Freigabe,Lesen}'));
CREATE POLICY write_fibu ON invoices FOR UPDATE USING(permitted('{Buchhaltung,Freigabe}'));
CREATE POLICY read_tasks ON tasks FOR SELECT USING(true);
CREATE POLICY add_tasks ON tasks FOR INSERT WITH CHECK(permitted('{Buchhaltung,Freigabe,Lohn}'));
CREATE FUNCTION op_allowed(k text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT CASE left(k,2) WHEN '6/' THEN permitted('{Lohn}') WHEN '7/' THEN permitted('{Buchhaltung,Freigabe,Lohn}') WHEN '9/' THEN permitted('{}') ELSE false END$$;
CREATE POLICY op_access ON operations FOR ALL USING(op_allowed(key)) WITH CHECK(op_allowed(key));
CREATE POLICY read_events ON audit FOR SELECT USING(permitted('{}') OR actor=principal() AND permitted('{Buchhaltung,Freigabe,Lohn}') AND (event NOT LIKE 'Lohnprüfung%' OR permitted('{Lohn}')));
CREATE POLICY append_event ON audit FOR INSERT WITH CHECK(actor=principal() AND permitted('{Buchhaltung,Freigabe,Lohn}'));
GRANT USAGE ON SCHEMA public TO ap1_runtime;
GRANT SELECT ON members,clients,assignments,invoices,tasks,operations,audit TO ap1_runtime;
GRANT UPDATE(payload) ON invoices TO ap1_runtime;
GRANT INSERT ON tasks,operations,audit TO ap1_runtime;
GRANT UPDATE(value) ON operations TO ap1_runtime;

-- Only the offline administration account can inspect access changes.
CREATE TABLE access_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  changed_at timestamptz NOT NULL DEFAULT now(),
  operator_name name NOT NULL DEFAULT session_user,
  relation_name text NOT NULL,
  action text NOT NULL,
  previous jsonb, updated jsonb
);
REVOKE ALL ON access_history FROM PUBLIC, ap1_runtime;
CREATE FUNCTION record_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO access_history(relation_name,action,previous,updated)
  VALUES (TG_TABLE_NAME,TG_OP,to_jsonb(OLD),to_jsonb(NEW));
  RETURN NULL;
END $$;
CREATE TRIGGER member_changes AFTER INSERT OR UPDATE OR DELETE ON members
 FOR EACH ROW EXECUTE FUNCTION record_access();
CREATE TRIGGER assignment_changes AFTER INSERT OR UPDATE OR DELETE ON assignments
 FOR EACH ROW EXECUTE FUNCTION record_access();
CREATE TRIGGER client_changes AFTER INSERT OR UPDATE OR DELETE ON clients
 FOR EACH ROW EXECUTE FUNCTION record_access();
