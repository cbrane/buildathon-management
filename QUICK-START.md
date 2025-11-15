# Quick Start Guide - Supabase Real-Time Multi-User System

## 🚀 Quick Setup (5 minutes)

### Step 1: Create Supabase Project (2 min)
1. Go to [supabase.com](https://supabase.com) and create a free account
2. Click "New Project" and fill in:
   - Name: `buildathon-management`
   - Database password: [choose a strong password]
   - Region: [closest to your location]
3. Wait ~2 minutes for setup to complete

### Step 2: Set Up Database (1 min)
1. In Supabase, click "SQL Editor" (left sidebar)
2. Click "New Query"
3. Copy all contents from `supabase-schema.sql` (in this folder)
4. Paste into editor and click "Run"
5. ✅ You should see "Success. No rows returned"

### Step 3: Enable Realtime (1 min)
1. Go to "Database" → "Replication" (left sidebar)
2. Find and toggle ON these 3 tables:
   - ✅ `participants`
   - ✅ `teams`
   - ✅ `check_ins`

### Step 4: Get API Keys (1 min)
1. Go to "Settings" → "API" (left sidebar)
2. Copy these two values:
   - **Project URL** (looks like `https://xxx.supabase.co`)
   - **anon public** key (long string starting with `eyJ...`)

### Step 5: Configure App (1 min)
1. In this project, copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and paste your values:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...your-key-here
   ```

3. Save the file

### Step 6: Run the App
```bash
npm run dev
```

Open browser to `http://localhost:5173`

You should see:
- ✅ "🟢 ● Live" indicator at top right
- ✅ No errors in browser console

---

## 📥 Import Your Data

1. Click "Backup & Data Tools" → "Import from CSV"
2. Select: `Generator Buildathon Registration Fall 2025.csv`
3. Wait for import to complete
4. Verify participants appear in the list

**Features Automatically Applied:**
- ✅ Spectators filtered and tagged
- ✅ Duplicate emails removed
- ✅ Teams created with proper numbering
- ✅ Team members assigned correctly

---

## ✅ Test Multi-User Real-Time

### Test 1: Same Computer
1. Open app in regular browser window
2. Open app in incognito/private window
3. Check in a participant in window 1
4. ✅ Verify it appears instantly in window 2

### Test 2: Two Devices
1. Open app on your laptop
2. Open app on your phone/tablet
3. Check in different participants from each device
4. ✅ Verify both changes sync immediately

**Expected Result:**
- Changes appear in < 1 second
- "● Live" indicator stays green
- No conflicts or errors

---

## 🎯 Event Day Usage

### For Check-In Operators

**View Filters:**
- **Competitors Only** - Default view for check-ins
- **Spectators Only** - For judges, faculty, parents
- **All Participants** - See everyone

**Check-In Process:**
1. Search for participant by name or school
2. Click "Check In" button
3. ✅ Green "Checked In" badge appears
4. Change syncs to all devices instantly

**Status Indicators:**
- 🟢 **● Live** - System working, changes syncing
- 🟡 **○ Connecting...** - Reconnecting (wait a moment)
- 🔴 **○ Disconnected** - Check internet connection

### Common Tasks

**Export Attendance Report:**
1. Click "Backup & Data Tools"
2. Click "Export Check-ins for Accounting"
3. CSV downloads with: Name, School, Email

**Create Backup:**
1. Click "Backup & Data Tools"
2. Click "Create Full Backup"
3. Save JSON file securely

**Add Walk-In Participant:**
1. Click "Add New Participant"
2. Fill in required fields
3. Click "Save"
4. ✅ Syncs to all devices immediately

---

## 🐛 Quick Troubleshooting

### ❌ "Connecting..." stays yellow
**Fix:**
1. Check internet connection
2. Verify Realtime is enabled in Supabase for all 3 tables
3. Refresh the page

### ❌ CSV import fails
**Fix:**
1. Verify CSV has "Full Name" and "Email" columns
2. Check browser console for specific error
3. Make sure .env file is configured correctly

### ❌ Changes don't sync
**Fix:**
1. Verify both devices show "● Live"
2. Check Supabase dashboard for any errors
3. Confirm Realtime replication is enabled

### ❌ "Supabase URL or Anon Key is missing"
**Fix:**
1. Create `.env` file (copy from `.env.example`)
2. Add your Supabase credentials
3. Restart dev server (`npm run dev`)

---

## 📦 Deployment (Optional)

### Deploy to Vercel (Recommended)
```bash
# Push to GitHub first
git add .
git commit -m "Add Supabase real-time features"
git push

# Then:
1. Go to vercel.com
2. Import your GitHub repo
3. Add environment variables:
   - VITE_SUPABASE_URL
   - VITE_SUPABASE_ANON_KEY
4. Deploy
```

Share the Vercel URL with your check-in team!

---

## 📚 Full Documentation

- **Complete Setup**: See `SETUP-INSTRUCTIONS.md`
- **What Changed**: See `MIGRATION-SUMMARY.md`
- **Database Schema**: See `supabase-schema.sql`

---

## ✨ New Features

✅ **Multi-User Check-In** - 2+ people can operate simultaneously  
✅ **Real-Time Sync** - Changes appear in < 1 second  
✅ **Spectator Management** - Separate view for non-competitors  
✅ **Duplicate Detection** - Auto-removes duplicate emails  
✅ **Connection Status** - Visual indicator of sync status  
✅ **Team Management** - Create/edit/delete teams in real-time  

---

## 🎉 You're Ready!

Your buildathon management system is now:
- ✅ Multi-user capable
- ✅ Real-time synced
- ✅ Ready for 200+ attendees
- ✅ Spectator-aware
- ✅ Duplicate-proof

**Questions?** Check the troubleshooting section or review the full setup guide.

Good luck with your buildathon! 🚀
