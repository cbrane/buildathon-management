#!/bin/bash

# Helper script to apply the Supabase schema
# Usage: ./apply-schema.sh

echo "🚀 Applying database schema to Supabase..."
echo ""
echo "This will create the following tables:"
echo "  - participants"
echo "  - teams"
echo "  - check_ins"
echo ""
echo "You'll be prompted for your database password."
echo "You can find it in: https://supabase.com/dashboard/project/zxapkmglksasycxfwpnu/settings/database"
echo ""

cd "$(dirname "$0")"

# Try to push the migration
supabase db push --linked

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Schema applied successfully!"
    echo ""
    echo "Next steps:"
    echo "1. Enable Realtime: https://supabase.com/dashboard/project/zxapkmglksasycxfwpnu/database/replication"
    echo "   - Enable for: participants, teams, check_ins"
    echo ""
    echo "2. Get your anon key: https://supabase.com/dashboard/project/zxapkmglksasycxfwpnu/settings/api"
    echo "   - Copy the 'anon public' key"
    echo "   - Update .env file with the key"
    echo ""
    echo "3. Test the app: npm run dev"
else
    echo ""
    echo "❌ Failed to apply schema."
    echo ""
    echo "Alternative: Apply manually via Dashboard"
    echo "1. Go to: https://supabase.com/dashboard/project/zxapkmglksasycxfwpnu/sql/new"
    echo "2. Copy the contents of: supabase-schema.sql"
    echo "3. Paste and click 'Run'"
fi
