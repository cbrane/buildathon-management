# Buildathon Management System - Setup Instructions

This guide will help you set up the multi-user real-time buildathon management system with Supabase.

## Prerequisites

- Node.js (v16 or higher)
- A Supabase account (free tier works fine for 200+ participants)
- Git

## Step 1: Supabase Project Setup

### 1.1 Create a Supabase Project

1. Go to [Supabase](https://supabase.com) and sign in
2. Click "New Project"
3. Name your project: `buildathon-management` (or any name you prefer)
4. Set a strong database password (save this securely)
5. Choose a region closest to your event location
6. Click "Create new project" and wait for it to initialize (~2 minutes)

### 1.2 Run the Database Schema

1. In your Supabase project, click on "SQL Editor" in the left sidebar
2. Click "New Query"
3. Open the file `supabase-schema.sql` in this repository
4. Copy all the SQL code and paste it into the Supabase SQL Editor
5. Click "Run" or press `Cmd/Ctrl + Enter`
6. You should see a success message

### 1.3 Enable Realtime

1. In your Supabase project, go to "Database" → "Replication"
2. Find and enable replication for these tables:
   - `participants`
   - `teams`
   - `check_ins`
3. Click the toggle to enable replication for each table

### 1.4 Get Your API Credentials

1. In your Supabase project, click on "Settings" → "API"
2. You'll need two values:
   - **Project URL**: Copy the URL (looks like `https://xxxxx.supabase.co`)
   - **Anon/Public Key**: Copy the `anon` key (long string starting with `eyJ...`)

## Step 2: Application Setup

### 2.1 Install Dependencies

```bash
cd /Users/cbrane/buildathon-management
npm install
```

### 2.2 Configure Environment Variables

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit the `.env` file and add your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key-here
   ```

3. Save the file

⚠️ **Important**: Never commit the `.env` file to git! It's already in `.gitignore`.

### 2.3 Import CSV Data

1. Start the development server:
   ```bash
   npm run dev
   ```

2. Open your browser to the URL shown (usually `http://localhost:5173`)

3. Click "Backup & Data Tools" → "Import from CSV"

4. Select your CSV file: `Generator Buildathon Registration Fall 2025.csv`

5. Wait for the import to complete

**Features of CSV Import:**
- ✅ Automatically filters out spectators
- ✅ Removes duplicate emails
- ✅ Creates teams with sequential numbering
- ✅ Assigns team members correctly
- ✅ Sets team lead status

## Step 3: Testing Multi-User Real-Time Sync

### 3.1 Test on Same Computer

1. Open the application in your primary browser
2. Open the application in a private/incognito window
3. Check in a participant in one window
4. Verify it appears instantly (< 1 second) in the other window
5. You should see the "● Live" indicator in green at the top

### 3.2 Test with Two Devices

1. Deploy the application (see Deployment section)
2. Open the app on two different devices (e.g., laptop and tablet)
3. Have two people check in different participants simultaneously
4. Verify both changes sync in real-time

## Step 4: Understanding the System

### Features

✅ **Multi-User Check-In**: 2+ operators can check in participants simultaneously
✅ **Real-Time Sync**: Changes appear in < 1 second across all devices
✅ **Spectator Management**: Spectators are filtered separately and shown in gray
✅ **Duplicate Detection**: Prevents duplicate email addresses during CSV import
✅ **Team Management**: Create teams, assign members, change team leads
✅ **Check-In Tracking**: Track who's checked in, export attendance reports
✅ **Data Backup**: Export/import all data as JSON backup

### View Modes

- **Competitors Only**: Shows only participants who can compete on teams
- **Spectators Only**: Shows only spectators (faculty, judges, parents, etc.)
- **All Participants**: Shows everyone

### Connection Status Indicator

- 🟢 **● Live**: Connected to real-time database
- 🟡 **○ Connecting...**: Establishing connection
- 🔴 **○ Disconnected**: Lost connection (check internet)

## Step 5: Deployment

### Option A: Vercel (Recommended)

1. Push your code to GitHub (if not already)
2. Go to [Vercel](https://vercel.com)
3. Click "Import Project"
4. Select your GitHub repository
5. Add environment variables:
   - `VITE_SUPABASE_URL`: Your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY`: Your Supabase anon key
6. Click "Deploy"
7. Share the deployment URL with your team

### Option B: Netlify

1. Push your code to GitHub
2. Go to [Netlify](https://netlify.com)
3. Click "Add new site" → "Import an existing project"
4. Connect to GitHub and select your repository
5. Build settings:
   - Build command: `npm run build`
   - Publish directory: `dist`
6. Add environment variables in "Site settings" → "Environment variables"
7. Click "Deploy"

## Troubleshooting

### "Connecting..." indicator stays yellow

**Solution**: 
- Check that you've enabled Realtime replication in Supabase
- Verify your `.env` file has correct credentials
- Check browser console for errors

### CSV import fails

**Solution**:
- Verify the CSV file has the correct column names
- Check that email addresses are present for all participants
- Look at browser console for specific error messages

### Changes don't sync between devices

**Solution**:
- Confirm both devices show "● Live" status
- Check your internet connection
- Verify Realtime is enabled in Supabase for all 3 tables
- Check Supabase logs in "Database" → "Logs"

### Participants can't be added to teams

**Solution**:
- Ensure participants aren't already on another team
- Check that the team exists in the Teams tab
- Verify database permissions in Supabase (RLS policies should be enabled)

## Data Backup & Recovery

### Create a Backup

1. Click "Backup & Data Tools" → "Create Full Backup"
2. Save the JSON file securely
3. Do this regularly during the event!

### Restore from Backup

1. Click "Backup & Data Tools" → "Restore from Backup"
2. Select your JSON backup file
3. Confirm (this will replace ALL current data)

### Export Check-In Report

1. After the event, click "Backup & Data Tools" → "Export Check-ins for Accounting"
2. This generates a CSV with: First Name, Last Name, School, Email
3. Use for attendance tracking and reimbursement

## Security Notes

- ✅ The `.env` file is in `.gitignore` - never commit it!
- ✅ Use Supabase Row Level Security (RLS) policies to restrict access if needed
- ✅ The anon key is safe to use in the frontend (it has limited permissions)
- ⚠️ Don't share your database password publicly

## Support

If you encounter issues:
1. Check the browser console for error messages
2. Check Supabase logs: Dashboard → "Database" → "Logs"
3. Review this setup guide again
4. Check that all 3 tables have Realtime enabled

## Event Day Checklist

- [ ] Supabase project is running
- [ ] Application is deployed and accessible
- [ ] CSV data is imported
- [ ] Real-time sync is working (test with 2 devices)
- [ ] Both check-in stations can access the app
- [ ] Internet connection is stable
- [ ] Backup of data is created
- [ ] Check-in operators are trained

Good luck with your buildathon! 🚀
