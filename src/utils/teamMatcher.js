// teamMatcher.js - Smart team matching algorithm

/**
 * Helper function to extract theme name (before colon) for comparison
 */
function extractThemeName(themeString) {
  if (!themeString) return '';
  return themeString.split(':')[0].trim().toLowerCase();
}

/**
 * Score a potential team match for a seeker based on:
 * - Theme preference (highest priority)
 * - Skill level diversity (mix beginners with advanced)
 * - School diversity (avoid same-school clustering)
 */
function scoreTeamMatch(seeker, team, teamMembers) {
  let score = 0;
  
  // THEME PREFERENCE (highest priority) - +100 points for match
  if (seeker.theme_preference && team.theme_preference) {
    const seekerTheme = extractThemeName(seeker.theme_preference);
    const teamTheme = extractThemeName(team.theme_preference);
    
    if (seekerTheme && teamTheme && seekerTheme === teamTheme) {
      score += 100;
    }
  }
  
  // SKILL LEVEL DIVERSITY - +50 points for good diversity
  if (seeker.experience_level && teamMembers.length > 0) {
    const seekerLevel = seeker.experience_level.toLowerCase();
    const teamLevels = teamMembers.map(m => (m.experience_level || '').toLowerCase());
    
    // Categorize levels
    const isBeginnerSeeker = seekerLevel.includes('beginner') || seekerLevel.includes('never');
    const isAdvancedSeeker = seekerLevel.includes('advanced') || seekerLevel.includes('expert');
    
    const teamHasBeginner = teamLevels.some(l => l.includes('beginner') || l.includes('never'));
    const teamHasAdvanced = teamLevels.some(l => l.includes('advanced') || l.includes('expert'));
    
    // Reward mixing skill levels
    if (isBeginnerSeeker && teamHasAdvanced) {
      score += 50; // Beginner joining advanced team - great mix!
    } else if (isAdvancedSeeker && teamHasBeginner) {
      score += 50; // Advanced joining beginner team - great mix!
    } else if (!isBeginnerSeeker && !isAdvancedSeeker) {
      score += 25; // Intermediate can fit anywhere
    }
  }
  
  // SCHOOL DIVERSITY - +30 points for different school
  if (seeker.school && teamMembers.length > 0) {
    const seekerSchool = seeker.school.toLowerCase().trim();
    const teamSchools = teamMembers.map(m => (m.school || '').toLowerCase().trim());
    
    // Count how many team members are from the same school
    const sameSchoolCount = teamSchools.filter(s => s === seekerSchool).length;
    
    if (sameSchoolCount === 0) {
      score += 30; // No one from same school - excellent diversity!
    } else if (sameSchoolCount === 1) {
      score += 15; // Only one person from same school - still good
    }
    // If 2+ from same school, no bonus (avoid clustering)
  }
  
  // TEAM SIZE PREFERENCE - slight bonus for teams needing more members
  const teamSize = teamMembers.length;
  if (teamSize < 3) {
    score += 10; // Help small teams first
  }
  
  return score;
}

/**
 * Find the best team match for a seeker
 * Returns { teamId, teamName, score } or null if no suitable team
 */
export function findBestTeamMatch(seeker, teams, allParticipants) {
  // Filter teams that have room (< 5 members)
  const availableTeams = teams.filter(team => {
    const memberCount = allParticipants.filter(p => p.team_id === team.id).length;
    return memberCount < 5;
  });
  
  if (availableTeams.length === 0) {
    return null; // No teams with space
  }
  
  let bestMatch = null;
  let bestScore = -1;
  
  for (const team of availableTeams) {
    // Get current team members
    const teamMembers = allParticipants.filter(p => p.team_id === team.id);
    
    // Calculate match score
    const score = scoreTeamMatch(seeker, team, teamMembers);
    
    if (score > bestScore) {
      bestScore = score;
      bestMatch = {
        teamId: team.id,
        teamName: team.name,
        teamLeader: team.leader_name,
        currentSize: teamMembers.length,
        score: score
      };
    }
  }
  
  return bestMatch;
}

/**
 * Auto-match all seekers to teams
 * Returns array of matches: [{ seeker, team, score }]
 */
export function autoMatchAllSeekers(seekers, teams, allParticipants) {
  const matches = [];
  
  // Sort seekers by:
  // 1. Those with strong theme preferences first (easier to match)
  // 2. Then by skill level (place advanced users first to help teams)
  const sortedSeekers = [...seekers].sort((a, b) => {
    // Prioritize those with theme preferences
    const aHasTheme = a.theme_preference ? 1 : 0;
    const bHasTheme = b.theme_preference ? 1 : 0;
    if (aHasTheme !== bHasTheme) return bHasTheme - aHasTheme;
    
    // Then by skill level (advanced first)
    const aLevel = (a.experience_level || '').toLowerCase();
    const bLevel = (b.experience_level || '').toLowerCase();
    const aIsAdvanced = aLevel.includes('advanced') || aLevel.includes('expert') ? 1 : 0;
    const bIsAdvanced = bLevel.includes('advanced') || bLevel.includes('expert') ? 1 : 0;
    return bIsAdvanced - aIsAdvanced;
  });
  
  // Create a working copy of teams and participants for simulation
  const workingParticipants = [...allParticipants];
  
  for (const seeker of sortedSeekers) {
    const match = findBestTeamMatch(seeker, teams, workingParticipants);
    
    if (match) {
      matches.push({
        seeker: {
          id: seeker.id,
          name: seeker.full_name,
          email: seeker.email,
          school: seeker.school,
          theme: seeker.theme_preference,
          experience: seeker.experience_level
        },
        team: match,
        score: match.score
      });
      
      // Update working participants to reflect this assignment
      // (so next iterations account for this match)
      const seekerIndex = workingParticipants.findIndex(p => p.id === seeker.id);
      if (seekerIndex !== -1) {
        workingParticipants[seekerIndex] = {
          ...workingParticipants[seekerIndex],
          team_id: match.teamId
        };
      }
    } else {
      // No suitable team found - this seeker stays unmatched
      matches.push({
        seeker: {
          id: seeker.id,
          name: seeker.full_name,
          email: seeker.email,
          school: seeker.school,
          theme: seeker.theme_preference,
          experience: seeker.experience_level
        },
        team: null,
        score: 0
      });
    }
  }
  
  return matches;
}

/**
 * Get detailed match statistics
 */
export function getMatchStatistics(matches) {
  const successful = matches.filter(m => m.team !== null);
  const failed = matches.filter(m => m.team === null);
  
  // Count by theme match
  const themeMatches = successful.filter(m => 
    m.seeker.theme && m.seeker.theme === m.team.teamTheme
  ).length;
  
  // Average score
  const avgScore = successful.length > 0
    ? successful.reduce((sum, m) => sum + m.score, 0) / successful.length
    : 0;
  
  return {
    totalSeekers: matches.length,
    matched: successful.length,
    unmatched: failed.length,
    themeMatches: themeMatches,
    averageScore: Math.round(avgScore)
  };
}
