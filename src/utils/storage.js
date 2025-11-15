import { supabase } from './supabase';
import { v4 as uuidv4 } from 'uuid';

// ==================== PARTICIPANT OPERATIONS ====================

async function getAllParticipants() {
  const { data, error } = await supabase
    .from('participants')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) {
    console.error('Error fetching participants:', error);
    throw error;
  }
  return data || [];
}

async function addParticipant(participant) {
  // Only include valid database columns - be explicit!
  // Database uses: name, college (NOT full_name, school)
  const newParticipant = {
    id: uuidv4(),
    name: participant.full_name || participant.name || '',
    email: participant.email || '',
    college: participant.school || participant.college || '',
    year_of_study: participant.year_of_study || '',
    experience_level: participant.experience_level || '',
    theme_preference: participant.theme_preference || '',
    registration_type: participant.registration_type || 'individual',
    seeking_team: participant.seeking_team !== undefined ? participant.seeking_team : true,
    is_team_lead: participant.is_team_lead === true ? true : false,
    is_team_member: participant.is_team_member === true ? true : false,
    is_spectator: participant.is_spectator === true ? true : false,
    team_id: participant.team_id || null,
    checked_in_at: null,
    created_at: new Date().toISOString()
  };
  
  const { data, error } = await supabase
    .from('participants')
    .insert([newParticipant])
    .select()
    .single();
  
  if (error) {
    console.error('Error adding participant:', error);
    throw error;
  }
  return data;
}

async function updateParticipant(id, updatedData) {
  let finalData = { ...updatedData };
  
  // Ensure status flags are consistent
  if (finalData.is_team_lead === true) {
    finalData.seeking_team = false;
    finalData.is_team_member = false;
  } else if (finalData.is_team_member === true) {
    finalData.seeking_team = false;
    finalData.is_team_lead = false;
  } else if (finalData.seeking_team === true) {
    finalData.is_team_lead = false;
    finalData.is_team_member = false;
  }
  
  const { data, error } = await supabase
    .from('participants')
    .update({
      ...finalData,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) {
    console.error('Error updating participant:', error);
    throw error;
  }
  return data;
}

async function deleteParticipant(id) {
  const { error } = await supabase
    .from('participants')
    .delete()
    .eq('id', id);
  
  if (error) {
    console.error('Error deleting participant:', error);
    throw error;
  }
}

// ==================== TEAM OPERATIONS ====================

async function getAllTeams() {
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) {
    console.error('Error fetching teams:', error);
    throw error;
  }
  
  // Add members array to each team by querying participants
  if (data && data.length > 0) {
    const teamsWithMembers = await Promise.all(
      data.map(async (team) => {
        const { data: members } = await supabase
          .from('participants')
          .select('id')
          .eq('team_id', team.id);
        
        return {
          ...team,
          members: members ? members.map(m => m.id) : []
        };
      })
    );
    return teamsWithMembers;
  }
  
  return data || [];
}

async function addTeam(team) {
  const newTeam = {
    ...team,
    id: uuidv4(),
    created_at: new Date().toISOString()
  };
  
  const { data, error } = await supabase
    .from('teams')
    .insert([newTeam])
    .select()
    .single();
  
  if (error) {
    console.error('Error adding team:', error);
    throw error;
  }
  
  // Return team with members array
  return {
    ...data,
    members: team.members || []
  };
}

async function updateTeam(id, updatedData) {
  const { data, error } = await supabase
    .from('teams')
    .update({
      ...updatedData,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) {
    console.error('Error updating team:', error);
    throw error;
  }
  
  // Fetch members for the updated team
  const { data: members } = await supabase
    .from('participants')
    .select('id')
    .eq('team_id', id);
  
  return {
    ...data,
    members: members ? members.map(m => m.id) : []
  };
}

async function deleteTeam(id) {
  // Get team members first
  const { data: participants } = await supabase
    .from('participants')
    .select('id')
    .eq('team_id', id);
  
  // Reset participants (set team_id to null, seeking_team to true)
  if (participants && participants.length > 0) {
    const { error: updateError } = await supabase
      .from('participants')
      .update({
        team_id: null,
        seeking_team: true,
        is_team_lead: false,
        is_team_member: false,
        updated_at: new Date().toISOString()
      })
      .eq('team_id', id);
    
    if (updateError) {
      console.error('Error resetting team members:', updateError);
    }
  }
  
  // Delete team
  const { error } = await supabase
    .from('teams')
    .delete()
    .eq('id', id);
  
  if (error) {
    console.error('Error deleting team:', error);
    throw error;
  }
  
  return {
    deletedTeam: { id },
    updatedParticipants: participants || []
  };
}

// ==================== MEMBER OPERATIONS ====================

async function addMemberToTeam(teamId, participantId) {
  // Check if participant is already on another team
  const { data: participant } = await supabase
    .from('participants')
    .select('team_id, name')
    .eq('id', participantId)
    .single();
  
  if (participant && participant.team_id && participant.team_id !== teamId) {
    const { data: currentTeam } = await supabase
      .from('teams')
      .select('name')
      .eq('id', participant.team_id)
      .single();
    
    const teamName = currentTeam ? currentTeam.name : "another team";
    throw new Error(`Participant ${participant.name} is already on ${teamName}. Please remove them from that team first.`);
  }
  
  // Check if this participant is the team lead
  const { data: team } = await supabase
    .from('teams')
    .select('leader_id')
    .eq('id', teamId)
    .single();
  
  const isTeamLead = team && team.leader_id === participantId;
  
  // Update participant
  const { data, error } = await supabase
    .from('participants')
    .update({
      team_id: teamId,
      seeking_team: false,
      is_team_lead: isTeamLead,
      is_team_member: !isTeamLead,
      updated_at: new Date().toISOString()
    })
    .eq('id', participantId)
    .select()
    .single();
  
  if (error) {
    console.error('Error adding member to team:', error);
    throw error;
  }
  
  return {
    team: team,
    participant: data
  };
}

async function removeMemberFromTeam(teamId, participantId) {
  // Check if participant is the team lead
  const { data: team } = await supabase
    .from('teams')
    .select('leader_id')
    .eq('id', teamId)
    .single();
  
  if (team && team.leader_id === participantId) {
    const { data: participant } = await supabase
      .from('participants')
      .select('name')
      .eq('id', participantId)
      .single();
    
    const participantName = participant ? participant.name : 'Team lead';
    console.warn(`Removing ${participantName} as team lead. Team should assign a new leader.`);
  }
  
  // Update participant
  const { data, error } = await supabase
    .from('participants')
    .update({
      team_id: null,
      seeking_team: true,
      is_team_member: false,
      is_team_lead: false,
      updated_at: new Date().toISOString()
    })
    .eq('id', participantId)
    .eq('team_id', teamId)
    .select()
    .single();
  
  if (error) {
    console.error('Error removing member from team:', error);
    throw error;
  }
  
  return {
    team: team,
    participant: data
  };
}

async function changeTeamLead(teamId, newLeaderId) {
  // Get the team
  const { data: team, error: teamError } = await supabase
    .from('teams')
    .select('*')
    .eq('id', teamId)
    .single();
  
  if (teamError) throw teamError;
  
  // Get the new leader
  const { data: newLeader, error: newLeaderError } = await supabase
    .from('participants')
    .select('*')
    .eq('id', newLeaderId)
    .single();
  
  if (newLeaderError) throw newLeaderError;
  
  // Check if new leader is on another team
  if (newLeader.team_id && newLeader.team_id !== teamId) {
    const { data: currentTeam } = await supabase
      .from('teams')
      .select('name')
      .eq('id', newLeader.team_id)
      .single();
    
    const teamName = currentTeam ? currentTeam.name : "another team";
    throw new Error(`Participant ${newLeader.name} is already on ${teamName}. Please remove them from that team first.`);
  }
  
  const currentLeaderId = team.leader_id;
  
  // Demote previous team lead to team member
  if (currentLeaderId) {
    await supabase
      .from('participants')
      .update({
        is_team_lead: false,
        is_team_member: true,
        updated_at: new Date().toISOString()
      })
      .eq('id', currentLeaderId);
  }
  
  // Promote new team lead
  await supabase
    .from('participants')
    .update({
      team_id: teamId,
      seeking_team: false,
      is_team_lead: true,
      is_team_member: false,
      updated_at: new Date().toISOString()
    })
    .eq('id', newLeaderId);
  
  // Update team
  const { data: updatedTeam, error: updateError } = await supabase
    .from('teams')
    .update({
      leader_id: newLeaderId,
      leader_name: newLeader.name,
      updated_at: new Date().toISOString()
    })
    .eq('id', teamId)
    .select()
    .single();
  
  if (updateError) throw updateError;
  
  // Fetch members
  const { data: members } = await supabase
    .from('participants')
    .select('id')
    .eq('team_id', teamId);
  
  return {
    team: {
      ...updatedTeam,
      members: members ? members.map(m => m.id) : []
    },
    previousTeamLead: currentLeaderId,
    newTeamLead: newLeader
  };
}

// ==================== CHECK-IN OPERATIONS ====================

async function getCheckins() {
  const { data, error } = await supabase
    .from('participants')
    .select('id, checked_in_at')
    .not('checked_in_at', 'is', null);
  
  if (error) {
    console.error('Error fetching check-ins:', error);
    throw error;
  }
  
  // Convert to map format { id: timestamp }
  return data.reduce((acc, p) => {
    acc[p.id] = p.checked_in_at;
    return acc;
  }, {});
}

async function checkInParticipant(participantId) {
  const timestamp = new Date().toISOString();
  
  // Update participant
  const { error: updateError } = await supabase
    .from('participants')
    .update({ checked_in_at: timestamp })
    .eq('id', participantId);
  
  if (updateError) {
    console.error('Error checking in participant:', updateError);
    throw updateError;
  }
  
  // Insert check-in record (will fail silently if already exists due to unique constraint)
  const { data, error } = await supabase
    .from('check_ins')
    .insert([{ participant_id: participantId, checked_in_at: timestamp }])
    .select()
    .single();
  
  // Ignore unique constraint violations
  if (error && !error.message.includes('duplicate') && !error.message.includes('unique')) {
    console.error('Error inserting check-in record:', error);
  }
  
  return { participantId, timestamp };
}

async function removeCheckin(participantId) {
  // Remove check-in timestamp from participant
  const { error: updateError } = await supabase
    .from('participants')
    .update({ checked_in_at: null })
    .eq('id', participantId);
  
  if (updateError) {
    console.error('Error removing check-in from participant:', updateError);
    throw updateError;
  }
  
  // Delete check-in record
  const { error } = await supabase
    .from('check_ins')
    .delete()
    .eq('participant_id', participantId);
  
  if (error) {
    console.error('Error deleting check-in record:', error);
    throw error;
  }
}

// ==================== CSV IMPORT ====================

async function importCSVDataToStorage(data) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    throw new Error('Invalid CSV data');
  }
  
  const participants = [];
  const teams = [];
  const emailMap = new Map(); // For last-wins duplicate detection
  const duplicateReport = {
    duplicatesFound: [],
    teamMemberDuplicates: [],
    totalDuplicates: 0
  };
  let teamCount = 0;
  
  console.log('Starting CSV import with', data.length, 'rows...');
  
  // PASS 1: Build email map with last occurrence (last-wins)
  const emailToRowIndex = new Map();
  data.forEach((row, index) => {
    const email = row['Email Address (please use your college\'s .edu email)'];
    if (email && email.trim() !== '') {
      const emailLower = email.toLowerCase().trim();
      if (emailToRowIndex.has(emailLower)) {
        // Record duplicate
        const firstIndex = emailToRowIndex.get(emailLower);
        duplicateReport.duplicatesFound.push({
          email: email,
          firstName: data[firstIndex]['Full Name'],
          firstRow: firstIndex + 1,
          latestName: row['Full Name'],
          latestRow: index + 1,
          kept: 'latest'
        });
        duplicateReport.totalDuplicates++;
      }
      emailToRowIndex.set(emailLower, index); // Always update to latest
    }
  });
  
  // PASS 2: Process rows, using only the last occurrence of each email
  const processedEmails = new Set();
  
  for (const row of data) {
    if (!row['Full Name'] || row['Full Name'].trim() === '') continue;
    
    const email = row['Email Address (please use your college\'s .edu email)'];
    if (!email || email.trim() === '') continue;
    
    const emailLower = email.toLowerCase().trim();
    
    // Skip if we already processed this email (earlier occurrence)
    if (processedEmails.has(emailLower)) {
      continue;
    }
    processedEmails.add(emailLower);
    
    // Check if spectator
    const registrationType = row['Are you registering as an individual or as a team?'];
    const isSpectator = registrationType?.includes('SPECTATOR');
    
    if (isSpectator) {
      participants.push({
        id: uuidv4(),
        name: row['Full Name'],
        email: email,
        college: row['College'] || '',
        year_of_study: row['Year of Study'] || '',
        registration_type: 'spectator',
        is_spectator: true,
        seeking_team: false,
        created_at: new Date().toISOString()
      });
      continue;
    }
    
    // Check if team or individual
    const isTeam = registrationType?.includes('team');
    
    if (isTeam) {
      teamCount++;
      
      // Create team leader ID
      const teamLeaderId = uuidv4();
      const teamId = uuidv4();
      
      // Create team leader
      const teamLeader = {
        id: teamLeaderId,
        name: row['Full Name'],
        email: email,
        college: row['College'] || '',
        year_of_study: row['Year of Study'] || '',
        experience_level: row['What is your team\'s collective experience with AI? (Select all that apply)'] || '',
        theme_preference: row['Which theme(s) is your team interested in?? (We\'ll use this for room judge balancing + matching)'] || '',
        registration_type: 'team_lead',
        is_team_lead: true,
        seeking_team: false,
        team_id: teamId,
        created_at: new Date().toISOString()
      };
      
      participants.push(teamLeader);
      
      // Create team
      const team = {
        id: teamId,
        name: `Team ${teamCount}`,
        leader_id: teamLeaderId,
        leader_name: row['Full Name'],
        college: row['College'] || '',
        theme_preference: row['Which theme(s) is your team interested in?? (We\'ll use this for room judge balancing + matching)'] || '',
        experience_level: row['What is your team\'s collective experience with AI? (Select all that apply)'] || '',
        seeking_members: row['Does your team need any additional members?']?.includes('Yes') || false,
        slots_needed: parseInt(row['How many more team members do you want to be matched with?']) || 0,
        created_at: new Date().toISOString()
      };
      
      teams.push(team);
      
      // Add team members (Additional Team Member 1-4)
      for (let i = 1; i <= 4; i++) {
        const memberName = row[`Full Name - Additional Team Member ${i}`];
        const memberEmail = row[`Email - Additional Team Member ${i} (please use their college .edu email)`];
        
        // KEY FIX: Include team members with emails even if name is missing
        // The email is what matters for communications!
        if (memberEmail && memberEmail.trim() !== '') {
          const memberEmailLower = memberEmail.toLowerCase().trim();
          
          // Check for duplicates
          if (processedEmails.has(memberEmailLower)) {
            duplicateReport.teamMemberDuplicates.push({
              email: memberEmail,
              name: memberName || 'Name not provided',
              teamLead: row['Full Name'],
              reason: 'Already registered as main participant'
            });
            console.warn(`Duplicate team member email skipped: ${memberEmail}`);
            continue;
          }
          processedEmails.add(memberEmailLower);
          
          // Use placeholder name if name is missing
          const displayName = (memberName && memberName.trim() !== '') 
            ? memberName 
            : `Team Member ${i} (${memberEmail.split('@')[0]})`;
          
          participants.push({
            id: uuidv4(),
            name: displayName,
            email: memberEmail,
            college: row['College'] || '',
            experience_level: row['What is your team\'s collective experience with AI? (Select all that apply)'] || '',
            theme_preference: row['Which theme(s) is your team interested in?? (We\'ll use this for room judge balancing + matching)'] || '',
            registration_type: 'team_member',
            is_team_member: true,
            seeking_team: false,
            team_id: teamId,
            created_at: new Date().toISOString()
          });
          
          console.log(`✅ Added team member: ${displayName} (${memberEmail})${!memberName ? ' [name missing, using placeholder]' : ''}`);
        }
      }
    } else {
      // Individual participant
      participants.push({
        id: uuidv4(),
        name: row['Full Name'],
        email: email,
        college: row['College'] || '',
        year_of_study: row['Year of Study'] || '',
        experience_level: row[' AI Experience Level '] || '',
        theme_preference: row['Which theme are you most interested in? (We\'ll use this for team matching)'] || '',
        registration_type: 'individual',
        seeking_team: true,
        created_at: new Date().toISOString()
      });
    }
  }
  
  console.log(`Prepared ${participants.length} participants and ${teams.length} teams for import`);
  
  // Print duplicate report
  console.log('\n=== DUPLICATE DETECTION REPORT ===');
  console.log(`Total duplicates found: ${duplicateReport.totalDuplicates}`);
  
  if (duplicateReport.duplicatesFound.length > 0) {
    console.log('\n📧 Main Registration Duplicates (Kept LATEST submission):');
    duplicateReport.duplicatesFound.forEach(dup => {
      console.log(`  • ${dup.email}`);
      console.log(`    - First: "${dup.firstName}" (row ${dup.firstRow}) ❌ SKIPPED`);
      console.log(`    - Latest: "${dup.latestName}" (row ${dup.latestRow}) ✅ KEPT`);
    });
  }
  
  if (duplicateReport.teamMemberDuplicates.length > 0) {
    console.log('\n👥 Team Member Duplicates (Already registered separately):');
    duplicateReport.teamMemberDuplicates.forEach(dup => {
      console.log(`  • ${dup.name} (${dup.email})`);
      console.log(`    - Listed on ${dup.teamLead}'s team but already registered ❌ SKIPPED`);
    });
  }
  
  console.log('\n✅ Import Summary:');
  console.log(`  - Total CSV rows: ${data.length}`);
  console.log(`  - Participants to import: ${participants.length}`);
  console.log(`  - Teams to import: ${teams.length}`);
  console.log(`  - Duplicates removed: ${duplicateReport.totalDuplicates + duplicateReport.teamMemberDuplicates.length}`);
  console.log('==================================\n');
  
  // Strategy: Insert in correct order to avoid foreign key conflicts
  // 1. Insert teams WITHOUT leader_id (to avoid circular reference)
  // 2. Insert participants (which can now reference teams)
  // 3. Update teams to add leader_id (now that participants exist)
  
  if (teams.length === 0 && participants.length === 0) {
    return { participants: [], teams: [] };
  }
  
  // Step 1: Insert teams without leader_id first
  let insertedTeams = [];
  if (teams.length > 0) {
    // Prepare teams without leader_id to avoid foreign key constraint
    const teamsWithoutLeader = teams.map(team => {
      const { leader_id, ...teamWithoutLeader } = team;
      return teamWithoutLeader;
    });
    
    const { data: teamsData, error: teamsError } = await supabase
      .from('teams')
      .insert(teamsWithoutLeader)
      .select();
    
    if (teamsError) {
      console.error('Error inserting teams:', teamsError);
      throw teamsError;
    }
    insertedTeams = teamsData;
    console.log(`Inserted ${insertedTeams.length} teams (without leaders)`);
  }
  
  // Step 2: Insert participants (they can now reference the teams)
  let insertedParticipants = [];
  if (participants.length > 0) {
    const { data: participantsData, error: participantsError } = await supabase
      .from('participants')
      .insert(participants)
      .select();
    
    if (participantsError) {
      console.error('Error inserting participants:', participantsError);
      throw participantsError;
    }
    insertedParticipants = participantsData;
    console.log(`Inserted ${insertedParticipants.length} participants`);
  }
  
  // Step 3: Update teams to add leader_id (now that participants exist)
  if (teams.length > 0 && insertedParticipants.length > 0) {
    // Create a map of team_id -> leader_id from original teams array
    const teamLeaderMap = {};
    teams.forEach(team => {
      if (team.leader_id) {
        teamLeaderMap[team.id] = team.leader_id;
      }
    });
    
    // Update each team with its leader
    const updatePromises = insertedTeams.map(async (team) => {
      const leaderId = teamLeaderMap[team.id];
      if (leaderId) {
        const { error } = await supabase
          .from('teams')
          .update({ leader_id: leaderId })
          .eq('id', team.id);
        
        if (error) {
          console.error(`Error updating team ${team.name} with leader:`, error);
        }
      }
    });
    
    await Promise.all(updatePromises);
    console.log(`Updated ${teams.length} teams with leader references`);
  }
  
  return {
    participants: insertedParticipants,
    teams: insertedTeams,
    duplicateReport: duplicateReport
  };
}

// ==================== BACKUP & RESTORE ====================

async function exportAllData() {
  const participants = await getAllParticipants();
  const teams = await getAllTeams();
  const checkins = await getCheckins();
  
  const exportData = {
    timestamp: new Date().toISOString(),
    participants,
    teams,
    checkins
  };
  
  return JSON.stringify(exportData, null, 2);
}

async function importAllData(jsonData) {
  try {
    const data = JSON.parse(jsonData);
    
    if (!data.participants || !data.teams) {
      throw new Error("Invalid backup data: missing required collections");
    }
    
    // Clear existing data
    await supabase.from('check_ins').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('participants').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // Insert teams first
    if (data.teams.length > 0) {
      const { error: teamsError } = await supabase
        .from('teams')
        .insert(data.teams);
      
      if (teamsError) throw teamsError;
    }
    
    // Insert participants
    if (data.participants.length > 0) {
      const { error: participantsError } = await supabase
        .from('participants')
        .insert(data.participants);
      
      if (participantsError) throw participantsError;
    }
    
    // Restore check-ins if they exist
    if (data.checkins) {
      const checkInRecords = Object.entries(data.checkins).map(([participantId, timestamp]) => ({
        participant_id: participantId,
        checked_in_at: timestamp
      }));
      
      if (checkInRecords.length > 0) {
        await supabase
          .from('check_ins')
          .insert(checkInRecords);
      }
    }
    
    return {
      success: true,
      participants: data.participants.length,
      teams: data.teams.length,
      checkins: data.checkins ? Object.keys(data.checkins).length : 0
    };
  } catch (error) {
    console.error("Error importing data:", error);
    throw new Error(`Failed to import data: ${error.message}`);
  }
}

async function exportCheckedInParticipantsCSV() {
  const participants = await getAllParticipants();
  const checkins = await getCheckins();
  
  // Filter participants who are checked in
  const checkedInParticipants = participants.filter(p => checkins[p.id]);
  
  // Build CSV header and rows
  const headers = ['First Name', 'Last Name', 'School', 'Email'];
  const csvRows = [];
  csvRows.push(headers.join(','));
  
  // Process each checked-in participant
  checkedInParticipants.forEach(participant => {
    const nameParts = (participant.name || '').split(' ');
    const firstName = nameParts.length > 0 ? nameParts[0] : '';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
    
    const formatCSVField = (value) => {
      if (value === null || value === undefined) return '';
      const stringValue = String(value);
      if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };
    
    const row = [
      formatCSVField(firstName),
      formatCSVField(lastName),
      formatCSVField(participant.college || ''),
      formatCSVField(participant.email || '')
    ];
    
    csvRows.push(row.join(','));
  });
  
  return csvRows.join('\n');
}

// Export all functions
// ==================== TEAM MATCHING OPERATIONS ====================

/**
 * Assign a participant to a team (smart matching)
 * IMPORTANT: Does NOT change participant's theme_preference
 * The team's theme is what matters for the team!
 */
async function assignParticipantToTeam(participantId, teamId) {
  try {
    // Get the team to use its theme
    const { data: team, error: teamError } = await supabase
      .from('teams')
      .select('theme_preference')
      .eq('id', teamId)
      .single();
    
    if (teamError) throw teamError;
    
    // Update participant with team assignment
    // Always use team's theme when assigning to a team
    const { data: participant, error: participantError } = await supabase
      .from('participants')
      .update({
        team_id: teamId,
        is_team_member: true,
        seeking_team: false,
        theme_preference: team.theme_preference || '' // Use team's theme
      })
      .eq('id', participantId)
      .select()
      .single();
    
    if (participantError) throw participantError;
    
    console.log(`✅ Assigned participant ${participantId} to team ${teamId} with theme: ${team.theme_preference}`);
    return participant;
  } catch (error) {
    console.error('Error assigning participant to team:', error);
    throw error;
  }
}

/**
 * Batch assign multiple participants to teams
 */
async function batchAssignParticipantsToTeams(assignments) {
  const results = [];
  const errors = [];
  
  for (const assignment of assignments) {
    try {
      const result = await assignParticipantToTeam(
        assignment.seekerId,
        assignment.teamId
      );
      results.push({
        success: true,
        seekerId: assignment.seekerId,
        teamId: assignment.teamId,
        data: result
      });
    } catch (error) {
      errors.push({
        success: false,
        seekerId: assignment.seekerId,
        teamId: assignment.teamId,
        error: error.message
      });
    }
  }
  
  console.log(`✅ Batch assignment complete: ${results.length} succeeded, ${errors.length} failed`);
  
  return {
    successful: results,
    failed: errors,
    total: assignments.length
  };
}

export {
  getAllParticipants,
  addParticipant,
  updateParticipant,
  deleteParticipant,
  getAllTeams,
  addTeam,
  updateTeam,
  deleteTeam,
  addMemberToTeam,
  removeMemberFromTeam,
  changeTeamLead,
  getCheckins,
  checkInParticipant,
  removeCheckin,
  importCSVDataToStorage,
  exportAllData,
  importAllData,
  exportCheckedInParticipantsCSV,
  assignParticipantToTeam,
  batchAssignParticipantsToTeams
};
