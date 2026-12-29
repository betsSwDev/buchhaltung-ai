-- AP1.1, once per database, run by the bootstrap account.
ALTER TABLE members ADD COLUMN manager boolean NOT NULL DEFAULT false,
 ADD COLUMN label text NOT NULL DEFAULT '',
 ADD COLUMN denied text[] NOT NULL DEFAULT '{}';
ALTER TABLE clients ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER POLICY assigned ON clients USING (tenant=office() AND NOT archived AND id IN(SELECT client FROM assignments));
ALTER TABLE access_history ADD COLUMN initiated_by uuid DEFAULT principal();
CREATE TABLE admin_revision(tenant uuid PRIMARY KEY, version bigint NOT NULL);
CREATE FUNCTION bump_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 INSERT INTO admin_revision VALUES (coalesce(NEW.tenant,OLD.tenant),1)
 ON CONFLICT(tenant) DO UPDATE SET version=admin_revision.version+1;
 RETURN NULL;
END $$;
CREATE TRIGGER revision_member AFTER INSERT OR UPDATE OR DELETE ON members FOR EACH ROW EXECUTE FUNCTION bump_revision();
CREATE TRIGGER revision_client AFTER INSERT OR UPDATE OR DELETE ON clients FOR EACH ROW EXECUTE FUNCTION bump_revision();
CREATE TRIGGER revision_assignment AFTER INSERT OR UPDATE OR DELETE ON assignments FOR EACH ROW EXECUTE FUNCTION bump_revision();

-- Explicit tenant predicates in this restricted privileged function.
CREATE FUNCTION manage(cmd jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 t uuid:=office(); caller uuid:=principal(); target uuid; cid int;
 v bigint; ids integer[]; old_name text; title text:=btrim(cmd->>'name');
BEGIN
 IF NOT EXISTS(SELECT FROM members WHERE tenant=t AND actor=caller AND active AND manager AND role='Admin')
 THEN RAISE insufficient_privilege; END IF;
 SELECT version INTO v FROM admin_revision WHERE tenant=t FOR UPDATE;
 IF NOT EXISTS(SELECT FROM members WHERE tenant=t AND actor=caller AND active AND manager AND role='Admin')
 THEN RAISE insufficient_privilege; END IF;
 IF cmd IS NOT NULL THEN
  IF (cmd->>'version')::bigint IS DISTINCT FROM v OR v IS NULL THEN RAISE serialization_failure; END IF;
  IF cmd->>'kind'='member' THEN
   target:=(cmd->>'actor')::uuid;
   IF target=caller OR EXISTS(SELECT FROM members WHERE tenant=t AND actor=target AND manager)
   THEN RAISE insufficient_privilege; END IF;
   IF (cmd->>'create')::boolean = EXISTS(SELECT FROM members WHERE tenant=t AND actor=target)
   THEN RAISE serialization_failure; END IF;
   ids:=ARRAY(SELECT jsonb_array_elements_text(cmd->'clients')::int);
   IF cardinality(ids)<>(SELECT count(*) FROM clients WHERE tenant=t AND id=ANY(ids))
   THEN RAISE check_violation; END IF;
   INSERT INTO members(tenant,actor,role,active,label,denied)
    VALUES(t,target,cmd->>'role',(cmd->>'active')::boolean,title,ARRAY(SELECT jsonb_array_elements_text(cmd->'denied')))
    ON CONFLICT(tenant,actor) DO UPDATE SET role=excluded.role,active=excluded.active,
      label=excluded.label,denied=excluded.denied WHERE NOT members.manager;
   IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
   DELETE FROM assignments WHERE tenant=t AND actor=target AND NOT(client=ANY(ids));
   INSERT INTO assignments SELECT t,target,unnest(ids) ON CONFLICT DO NOTHING;
  ELSIF cmd->>'kind'='client' THEN
   cid:=(cmd->>'id')::int;
   IF (cmd->>'create')::boolean THEN
    INSERT INTO clients(tenant,id,name) VALUES(t,cid,title);
   ELSE
    SELECT name INTO STRICT old_name FROM clients WHERE tenant=t AND id=cid FOR UPDATE;
    UPDATE clients SET name=title,archived=(cmd->>'archived')::boolean WHERE tenant=t AND id=cid;
    IF old_name<>title THEN
     UPDATE invoices SET payload=payload||jsonb_build_object('c',title,'revision',(payload->>'revision')::int+1)
      WHERE tenant=t AND client=cid;
     UPDATE operations SET key=left(key,2)||title||'/'||split_part(key,'/',3) WHERE tenant=t AND client=cid;
    END IF;
   END IF;
  ELSE RAISE check_violation;
  END IF;
 END IF;
 RETURN jsonb_build_object('version',(SELECT version FROM admin_revision WHERE tenant=t),
 'members',coalesce((SELECT jsonb_agg(jsonb_build_object('name',label,'actor',actor,'role',role,'manager',manager,
 'active',active,'denied',denied,'clients',ARRAY(SELECT client FROM assignments a WHERE a.tenant=t AND a.actor=m.actor ORDER BY client)) ORDER BY label,actor)
 FROM members m WHERE m.tenant=t),'[]'),
 'clients',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'archived',archived) ORDER BY id)
 FROM clients WHERE tenant=t),'[]'));
END $$;
REVOKE ALL ON FUNCTION manage(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION manage(jsonb) TO ap1_runtime;
