import React, { useState, useEffect } from 'react';
import { 
  getAllParticipants, 
  addParticipant, 
  updateParticipant, 
  deleteParticipant,
  checkInParticipant,
  removeCheckin,
  getCheckins,
  getAllTeams,
  assignParticipantToTeam
} from '../utils/storage';
import { supabase } from '../utils/supabase';
import ParticipantForm from './ParticipantForm';
import { findBestTeamMatch } from '../utils/teamMatcher';

export default function ParticipantManagement({ onParticipantsChange, initialCheckins = {} }) {
  const [participants, setParticipants] = useState([]);
  const [checkins, setCheckins] = useState(initialCheckins);
  const [teams, setTeams] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [viewMode, setViewMode] = useState('competitors');
  const [sortBy, setSortBy] = useState('recent'); // New: sort order
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadParticipants();
    
    // Set up realtime subscription for participant changes
    const participantsSubscription = supabase
      .channel('participant-updates')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'participants' },
        (payload) => {
          console.log('🔄 Participant realtime:', payload.eventType, payload.new?.full_name || payload.old?.full_name);
          
          // Optimistic update based on event type
          if (payload.eventType === 'INSERT') {
            console.log('➕ Adding participant to list');
            setParticipants(prev => [payload.new, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            console.log('✏️ Updating participant in list');
            setParticipants(prev => prev.map(p => 
              p.id === payload.new.id ? payload.new : p
            ));
            
            // Handle check-in state changes
            if (payload.new.checked_in_at && !payload.old?.checked_in_at) {
              console.log('✅ Check-in added');
              setCheckins(prev => ({
                ...prev,
                [payload.new.id]: payload.new.checked_in_at
              }));
            } else if (!payload.new.checked_in_at && payload.old?.checked_in_at) {
              console.log('❌ Check-in removed');
              setCheckins(prev => {
                const updated = { ...prev };
                delete updated[payload.new.id];
                return updated;
              });
            }
          } else if (payload.eventType === 'DELETE') {
            console.log('🗑️ Deleting participant from list');
            setParticipants(prev => prev.filter(p => p.id !== payload.old.id));
            // Also remove from checkins if checked in
            setCheckins(prev => {
              const updated = { ...prev };
              delete updated[payload.old.id];
              return updated;
            });
          }
        }
      )
      .subscribe();
    
    // Set up realtime subscription for check-ins table
    const checkinsSubscription = supabase
      .channel('checkins-updates')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'check_ins' },
        (payload) => {
          console.log('🔄 Check-in table realtime:', payload.eventType, payload.new?.participant_id || payload.old?.participant_id);
          
          if (payload.eventType === 'INSERT') {
            console.log('✅ Check-in INSERT detected');
            setCheckins(prev => ({
              ...prev,
              [payload.new.participant_id]: payload.new.checked_in_at
            }));
          } else if (payload.eventType === 'DELETE') {
            console.log('❌ Check-in DELETE detected');
            setCheckins(prev => {
              const updated = { ...prev };
              delete updated[payload.old.participant_id];
              return updated;
            });
          }
        }
      )
      .subscribe();
    
    // Set up realtime subscription for teams table
    const teamsSubscription = supabase
      .channel('teams-updates')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'teams' },
        (payload) => {
          console.log('🔄 Team realtime:', payload.eventType, payload.new?.name || payload.old?.name);
          
          if (payload.eventType === 'INSERT') {
            setTeams(prev => [...prev, payload.new]);
          } else if (payload.eventType === 'UPDATE') {
            setTeams(prev => prev.map(t => 
              t.id === payload.new.id ? payload.new : t
            ));
          } else if (payload.eventType === 'DELETE') {
            setTeams(prev => prev.filter(t => t.id !== payload.old.id));
          }
        }
      )
      .subscribe();
    
    return () => {
      participantsSubscription.unsubscribe();
      checkinsSubscription.unsubscribe();
      teamsSubscription.unsubscribe();
    };
  }, []);

  async function loadParticipants() {
    setIsLoading(true);
    try {
      // Load participants and teams in parallel for better performance
      const [data, teamsData] = await Promise.all([
        getAllParticipants(),
        getAllTeams()
      ]);
      
      // Only fetch checkins if we don't have initial data
      if (Object.keys(checkins).length === 0) {
        const checkinsData = await getCheckins();
        setCheckins(checkinsData || {});
      }
      
      setParticipants(data || []);
      setTeams(teamsData || []);
      
      // Debug log for team leader-team mappings
      if (teamsData && teamsData.length > 0 && data && data.length > 0) {
        console.log("Team Leads and their teams:");
        const teamLeads = data.filter(p => p.isTeamLead);
        teamLeads.forEach(lead => {
          const leadTeam = teamsData.find(t => t.leaderId === lead.id);
          console.log(`Team Lead: ${lead.name} (${lead.id}), Team ID: ${lead.teamId || 'Not set'}, Found Team: ${leadTeam ? leadTeam.name : 'None'}`);
        });
      }
      
      // Notify parent component if callback exists
      if (onParticipantsChange) onParticipantsChange(data || []);
    } catch (error) {
      console.error('Error loading participants:', error);
      alert('Failed to load participants. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleAddParticipant(formData) {
    try {
      await addParticipant(formData);
      setShowForm(false);
      // No need to reload - realtime subscription will update automatically
      console.log('✅ Participant added - waiting for realtime update');
    } catch (error) {
      console.error('Error adding participant:', error);
      alert('Failed to add participant. Please try again.');
    }
  }

  async function handleUpdateParticipant(formData) {
    try {
      await updateParticipant(editingParticipant.id, formData);
      setShowForm(false);
      setEditingParticipant(null);
      // No need to reload - realtime subscription will update automatically
      console.log('✅ Participant updated - waiting for realtime update');
    } catch (error) {
      console.error('Error updating participant:', error);
      alert('Failed to update participant. Please try again.');
    }
  }

  async function handleDeleteParticipant(id) {
    if (!window.confirm('Are you sure you want to delete this participant? This action cannot be undone.')) {
      return;
    }
    
    try {
      await deleteParticipant(id);
      // No need to reload - realtime subscription will update automatically
      console.log('✅ Participant deleted - waiting for realtime update');
    } catch (error) {
      console.error('Error deleting participant:', error);
      alert('Failed to delete participant. Please try again.');
    }
  }

  async function handleMatchToTeam(participant) {
    try {
      // Find best team match
      const match = findBestTeamMatch(participant, teams, participants);
      
      if (!match) {
        alert(`No suitable teams found for ${participant.name}.\n\nAll teams may be full or there are no teams seeking members.`);
        return;
      }
      
      // Confirm assignment
      const confirmed = window.confirm(
        `Match ${participant.name} to team?\n\n` +
        `Team: ${match.teamName}\n` +
        `Team Leader: ${match.teamLeader}\n` +
        `Current Size: ${match.currentSize}/5\n` +
        `Match Score: ${match.score}\n\n` +
        `Click OK to assign.`
      );
      
      if (!confirmed) return;
      
      // Assign to team
      await assignParticipantToTeam(participant.id, match.teamId);
      
      alert(`✅ ${participant.name} assigned to ${match.teamName}!`);
      
      // Realtime will update automatically
      console.log(`✅ Matched ${participant.name} to ${match.teamName}`);
      
    } catch (error) {
      console.error('Error matching to team:', error);
      alert('Failed to match participant to team. Please try again.');
    }
  }

  async function handleCheckIn(id) {
    try {
      // Check in the participant
      const result = await checkInParticipant(id);
      
      // Update local checkins state immediately for UI responsiveness
      const updatedCheckins = { ...checkins, [id]: result.timestamp };
      setCheckins(updatedCheckins);
      
      // Notify the parent component of the change
      if (onParticipantsChange) {
        // Re-fetch all participants to be safe
        const updatedParticipants = await getAllParticipants();
        setParticipants(updatedParticipants);
        onParticipantsChange(updatedParticipants, updatedCheckins);
      }
    } catch (error) {
      console.error('Error checking in participant:', error);
      alert('Failed to check in participant. Please try again.');
    }
  }

  async function handleRemoveCheckin(id) {
    try {
      // Remove the check-in
      await removeCheckin(id);
      
      // Update local checkins state immediately for UI responsiveness
      const updatedCheckins = { ...checkins };
      delete updatedCheckins[id];
      setCheckins(updatedCheckins);
      
      // Notify the parent component of the change
      if (onParticipantsChange) {
        // Re-fetch all participants to be safe
        const updatedParticipants = await getAllParticipants();
        setParticipants(updatedParticipants);
        onParticipantsChange(updatedParticipants, updatedCheckins);
      }
    } catch (error) {
      console.error('Error removing check-in:', error);
      alert('Failed to remove check-in. Please try again.');
    }
  }

  function handleEdit(participant) {
    setEditingParticipant(participant);
    setShowForm(true);
  }

  function handleCancel() {
    setShowForm(false);
    setEditingParticipant(null);
  }
  
  // Helper function to clean up theme display
  function cleanThemeName(theme) {
    if (!theme) return '-';
    // Extract just the main theme name (before the colon) and remove extra whitespace
    const themeName = theme.split(':')[0].trim();
    return themeName || theme.trim();
  }

  // Helper function to get team info for a participant
  function getTeamInfo(participant) {
    // If we received a teamId directly (for backward compatibility)
    if (typeof participant === 'string') {
      const teamId = participant;
      const team = teams.find(team => team.id === teamId);
      if (!team) return { name: 'Unknown Team', number: '?', theme: '-' };
      
      // Extract the team number from the name
      const teamNumber = team.name.replace(/\D/g, '');
      return { 
        name: team.name,
        number: teamNumber || '?',
        theme: team.theme_preference || '-'
      };
    }
    
    // If we have a participant object
    if (participant) {
      // If participant has a team_id, use it to find the team
      if (participant.team_id) {
        const team = teams.find(team => team.id === participant.team_id);
        if (team) {
          const teamNumber = team.name.replace(/\D/g, '');
          return { 
            name: team.name,
            number: teamNumber || '?',
            theme: team.theme_preference || '-'
          };
        }
      }
      
      // If participant is a team lead, find their team by leader_id
      if (participant.is_team_lead) {
        const team = teams.find(team => team.leader_id === participant.id);
        if (team) {
          const teamNumber = team.name.replace(/\D/g, '');
          return { 
            name: team.name,
            number: teamNumber || '?'
          };
        }
      }
    }
    
    // Default case - no team found
    return { name: '-', number: '-' };
  }

  // Filter participants based on search term, filter status, and view mode
  const filteredParticipants = participants
    .filter(participant => {
      // First filter by spectator view mode
      if (viewMode === 'spectators' && !participant.is_spectator) return false;
      if (viewMode === 'competitors' && participant.is_spectator) return false;
      
      const matchesSearch = searchTerm === '' || 
        (participant.name && participant.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (participant.college && participant.college.toLowerCase().includes(searchTerm.toLowerCase())) ||
        // Allow searching by team number - pass the entire participant
        getTeamInfo(participant).number.includes(searchTerm);
      
      if (!matchesSearch) return false;
      
      // Filter by status
      if (filterStatus === 'seeking-team') {
        return participant.seeking_team && !participant.team_id && !participant.is_team_lead;
      } else if (filterStatus === 'in-team') {
        return participant.team_id || participant.is_team_lead || participant.is_team_member;
      } else if (filterStatus === 'checked-in') {
        return !!checkins[participant.id];
      } else if (filterStatus === 'not-checked-in') {
        return !checkins[participant.id];
      }
      
      return true; // 'all' filter
    })
    // Sort participants based on sort option
    .sort((a, b) => {
      if (sortBy === 'recent') {
        // Sort by created_at timestamp - newest first
        const dateA = new Date(a.created_at || 0);
        const dateB = new Date(b.created_at || 0);
        return dateB - dateA; // Descending order (newest first)
      } else if (sortBy === 'name') {
        // Sort alphabetically by name
        const nameA = (a.name || '').toLowerCase();
        const nameB = (b.name || '').toLowerCase();
        return nameA.localeCompare(nameB);
      }
      return 0;
    });

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h3>Participants Management</h3>
        <button 
          className="btn btn-primary" 
          onClick={() => {
            setEditingParticipant(null);
            setShowForm(!showForm);
          }}
        >
          {showForm ? 'Cancel' : 'Add New Participant'}
        </button>
      </div>
      
      {showForm && (
        <div className="mb-4">
          <ParticipantForm 
            participant={editingParticipant}
            onSubmit={editingParticipant ? handleUpdateParticipant : handleAddParticipant}
            onCancel={handleCancel}
            title={editingParticipant ? 'Edit Participant' : 'Add New Participant'}
          />
        </div>
      )}
      
      <div className="card mb-4">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-3">
              <div className="input-group">
                <span className="input-group-text">
                  <i className="bi bi-search"></i>
                </span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search by name, college, or team number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="col-md-3">
              <select 
                className="form-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="recent">Sort: Newest First</option>
                <option value="name">Sort: A-Z</option>
              </select>
            </div>
            <div className="col-md-3">
              <select 
                className="form-select"
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value)}
              >
                <option value="competitors">Competitors Only</option>
                <option value="spectators">Spectators Only</option>
                <option value="all">All Participants</option>
              </select>
            </div>
            <div className="col-md-3">
              <select 
                className="form-select"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="all">All Participants</option>
                <option value="seeking-team">Seeking Team</option>
                <option value="in-team">In Team</option>
                <option value="checked-in">Checked In</option>
                <option value="not-checked-in">Not Checked In</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      
      {isLoading ? (
        <div className="text-center my-5">
          <div className="spinner-border" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="mt-2">Loading participants...</p>
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-striped table-hover">
            <thead>
              <tr>
                <th>Name</th>
                <th>College</th>
                <th>Status</th>
                <th title="The team number assigned to this participant">Team Number</th>
                <th>Theme</th>
                <th>Experience</th>
                <th>Check-in</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredParticipants.length > 0 ? (
                filteredParticipants.map(participant => (
                  <tr key={participant.id} className={participant.is_spectator ? 'table-secondary' : ''}>
                    <td>
                      {participant.name}
                      {participant.is_spectator && 
                        <span className="badge bg-secondary ms-2">Spectator</span>
                      }
                    </td>
                    <td>{participant.college || '-'}</td>
                    <td>
                      {participant.is_spectator ? (
                        <span className="badge bg-secondary">Spectator</span>
                      ) : (
                        <>
                          {participant.is_team_lead && <span className="badge bg-success me-1">Team Lead</span>}
                          {participant.is_team_member && <span className="badge bg-info me-1">Team Member</span>}
                          {participant.seeking_team && !participant.team_id && !participant.is_team_lead && 
                            <span className="badge bg-warning">Seeking Team</span>}
                          {!participant.seeking_team && !participant.is_team_lead && !participant.is_team_member && 
                            <span className="badge bg-secondary">Not Seeking</span>}
                          {(participant.team_id || participant.is_team_lead) && 
                            <span className="badge bg-primary ms-1">Team Assigned</span>}
                        </>
                      )}
                    </td>
                    <td>
                      {participant.is_spectator ? (
                        <span className="text-muted">N/A</span>
                      ) : (
                        (participant.team_id || participant.is_team_lead) ? (
                          <strong className={participant.is_team_lead ? "text-success" : "text-primary"}>
                            {getTeamInfo(participant).number}
                            {participant.is_team_lead && 
                              <span className="ms-1" title="Team Lead">👑</span>}
                          </strong>
                        ) : '-'
                      )}
                    </td>
                    <td>
                      {participant.is_spectator ? (
                        <span className="text-muted">N/A</span>
                      ) : (
                        (participant.team_id || participant.is_team_lead) ? (
                          cleanThemeName(getTeamInfo(participant).theme)
                        ) : (
                          cleanThemeName(participant.theme_preference)
                        )
                      )}
                    </td>
                    <td>{participant.experience_level || '-'}</td>
                    <td>
                      <div className="d-flex gap-1" style={{ minWidth: '120px' }}>
                        {checkins[participant.id] ? (
                          <>
                            <span className="badge bg-success d-flex align-items-center px-2">Checked In</span>
                            <button 
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleRemoveCheckin(participant.id)}
                              title="Remove check-in"
                              style={{ width: '30px', height: '30px', padding: '0px' }}
                            >
                              <i className="bi bi-x"></i>
                            </button>
                          </>
                        ) : (
                          <button 
                            className="btn btn-sm btn-success"
                            onClick={() => handleCheckIn(participant.id)}
                            style={{ width: '100px' }}
                          >
                            Check In
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex gap-1 flex-wrap">
                        <button 
                          className="btn btn-sm btn-primary"
                          onClick={() => handleEdit(participant)}
                          style={{ width: '70px' }}
                        >
                          Edit
                        </button>
                        <button 
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDeleteParticipant(participant.id)}
                          style={{ width: '70px' }}
                        >
                          Delete
                        </button>
                        {/* Show Match Team button for participants without teams */}
                        {!participant.team_id && !participant.is_team_lead && (
                          <button 
                            className="btn btn-sm btn-success"
                            onClick={() => handleMatchToTeam(participant)}
                            style={{ width: '110px' }}
                            title="Find and assign to best matching team"
                          >
                            🎯 Match Team
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="text-center">
                    {searchTerm || filterStatus !== 'all' ? 
                      'No participants match your search criteria.' : 
                      'No participants found. Add a new participant or import from CSV.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      
      <div className="d-flex justify-content-between mt-3">
        <p className="text-muted mb-0">Total: {filteredParticipants.length} participants shown</p>
        <p className="text-muted mb-0">
          Checked in: {Object.keys(checkins).length} / {participants.length}
        </p>
      </div>
    </div>
  );
}