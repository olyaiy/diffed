# Database

Schema: `src/db/schema.ts`. Migrations in this folder are generated, so don't edit them by hand.

## Change the schema

```bash
npm run db:generate   # writes a new SQL migration here
npm run db:migrate    # applies it to Neon (uses DATABASE_URL_ADMIN)
```

## First-time setup

1. Create a Neon project and copy the owner connection string into `DATABASE_URL_ADMIN`.
2. Run `npm run db:migrate`, then `npm run db:seed` to load the examples.
3. Create a read-only role for the web app. In the Neon console, add a role named `diffed_reader`, then run this in the SQL editor:

   ```sql
   GRANT USAGE ON SCHEMA public TO diffed_reader;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO diffed_reader;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO diffed_reader;
   ```

4. Copy that role's pooled connection string into `DATABASE_URL`.
