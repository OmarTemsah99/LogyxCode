-- Conditionally mock auth schema/uid() function (only if auth schema is missing, i.e., in clean/shadow databases)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'auth') THEN
    EXECUTE 'CREATE SCHEMA auth';
    EXECUTE 'CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS ''SELECT null::uuid;''';
  END IF;
END $$;

-- Enable RLS on core tables
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Folder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Document" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Bookmark" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ThoughtsBoard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Fokera" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ThoughtBubble" ENABLE ROW LEVEL SECURITY;

-- 1. Policies for "User"
CREATE POLICY "Users can manage their own profile" ON "User"
  FOR ALL
  USING (auth.uid()::text = id)
  WITH CHECK (auth.uid()::text = id);

-- 2. Policies for "Project"
CREATE POLICY "Members can manage workspace projects" ON "Project"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "Member"
      WHERE "Member"."organizationId" = "Project"."organizationId"
        AND "Member"."userId" = auth.uid()::text
    )
  );

-- 3. Policies for "Folder"
CREATE POLICY "Members can manage workspace folders" ON "Folder"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "Project"
      JOIN "Member" ON "Member"."organizationId" = "Project"."organizationId"
      WHERE "Project".id = "Folder"."projectId"
        AND "Member"."userId" = auth.uid()::text
    )
  );

-- 4. Policies for "Document"
CREATE POLICY "Members can manage workspace documents" ON "Document"
  FOR ALL
  USING (
    "isPublic" = true OR
    EXISTS (
      SELECT 1 FROM "Project"
      JOIN "Member" ON "Member"."organizationId" = "Project"."organizationId"
      WHERE "Project".id = "Document"."projectId"
        AND "Member"."userId" = auth.uid()::text
    )
  );