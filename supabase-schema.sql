-- Buildathon Management Database Schema for Supabase
-- Execute this SQL in your Supabase SQL Editor

-- Create teams table first (referenced by participants)
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  leader_id UUID,
  leader_name TEXT,
  college TEXT,
  theme_preference TEXT,
  experience_level TEXT,
  seeking_members BOOLEAN DEFAULT false,
  slots_needed INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create participants table
CREATE TABLE IF NOT EXISTS participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  college TEXT,
  year_of_study TEXT,
  experience_level TEXT,
  theme_preference TEXT,
  registration_type TEXT,
  is_spectator BOOLEAN DEFAULT false,
  seeking_team BOOLEAN DEFAULT false,
  is_team_lead BOOLEAN DEFAULT false,
  is_team_member BOOLEAN DEFAULT false,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create check_ins table for audit trail
CREATE TABLE IF NOT EXISTS check_ins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  participant_id UUID REFERENCES participants(id) ON DELETE CASCADE UNIQUE,
  checked_in_at TIMESTAMPTZ DEFAULT now(),
  checked_in_by TEXT
);

-- Add foreign key constraint to teams table (circular reference)
ALTER TABLE teams 
  ADD CONSTRAINT fk_teams_leader 
  FOREIGN KEY (leader_id) 
  REFERENCES participants(id) 
  ON DELETE SET NULL;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_participants_email ON participants(email);
CREATE INDEX IF NOT EXISTS idx_participants_team_id ON participants(team_id);
CREATE INDEX IF NOT EXISTS idx_participants_registration_type ON participants(registration_type);
CREATE INDEX IF NOT EXISTS idx_participants_is_spectator ON participants(is_spectator);
CREATE INDEX IF NOT EXISTS idx_teams_leader_id ON teams(leader_id);
CREATE INDEX IF NOT EXISTS idx_check_ins_participant_id ON check_ins(participant_id);

-- Enable Row Level Security on all tables
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_ins ENABLE ROW LEVEL SECURITY;

-- Create policies for public read/write access (can be restricted later)
-- Participants policies
CREATE POLICY "Enable read for all" ON participants FOR SELECT USING (true);
CREATE POLICY "Enable insert for all" ON participants FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for all" ON participants FOR UPDATE USING (true);
CREATE POLICY "Enable delete for all" ON participants FOR DELETE USING (true);

-- Teams policies
CREATE POLICY "Enable read for all" ON teams FOR SELECT USING (true);
CREATE POLICY "Enable insert for all" ON teams FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for all" ON teams FOR UPDATE USING (true);
CREATE POLICY "Enable delete for all" ON teams FOR DELETE USING (true);

-- Check-ins policies
CREATE POLICY "Enable read for all" ON check_ins FOR SELECT USING (true);
CREATE POLICY "Enable insert for all" ON check_ins FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for all" ON check_ins FOR UPDATE USING (true);
CREATE POLICY "Enable delete for all" ON check_ins FOR DELETE USING (true);

-- Enable Realtime on all tables
-- NOTE: You also need to enable Realtime in the Supabase Dashboard:
-- 1. Go to Database > Replication
-- 2. Select the tables: participants, teams, check_ins
-- 3. Enable replication for each table
