import React, { useState, useEffect, useRef } from 'react';
import ParticipantManagement from './ParticipantManagement';
import TeamManagement from './TeamManagement';
import { 
  importCSVDataToStorage, 
  getAllParticipants, 
  getAllTeams, 
  getCheckins,
  exportAllData,
  importAllData,
  exportCheckedInParticipantsCSV
} from '../utils/storage';
import { supabase } from '../utils/supabase';
import Papa from 'papaparse';

export default function ManagementDashboard() {
  // Default to 'participants' tab instead of stats
  const [activeTab, setActiveTab] = useState('participants');
  // Add a state to track if stats are expanded or collapsed
  const [showStats, setShowStats] = useState(false);
  
  const [participants, setParticipants] = useState([]);
  const [teams, setTeams] = useState([]);
  const [checkins, setCheckins] = useState({});
  const [showDataMenu, setShowDataMenu] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState('connecting');
  
  // Refs for file input elements
  const csvImportRef = useRef(null);
  const backupImportRef = useRef(null);
  const [stats, setStats] = useState({
    totalParticipants: 0,
    totalTeams: 0,
    participantsWithoutTeam: 0,
    teamsSeekingMembers: 0,
    checkedInCount: 0
  });

  // Initial data load
  useEffect(() => {
    loadData();
  }, []);

  // Auto-update stats whenever data changes (from initial load OR realtime updates)
  useEffect(() => {
    updateStats(participants, teams, checkins);
  }, [participants, teams, checkins]);

  // Set up realtime subscriptions
  useEffect(() => {
    const participantsSubscription = supabase
      .channel('participants-all-changes')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'participants' },
        (payload) => {
          console.log('🔄 Participant change:', payload.eventType, payload.new?.full_name || payload.old?.full_name);
          
          // Optimistic update - apply change immediately without refetching
          setParticipants(prevParticipants => {
            if (payload.eventType === 'INSERT') {
              return [...prevParticipants, payload.new];
            } else if (payload.eventType === 'UPDATE') {
              return prevParticipants.map(p => p.id === payload.new.id ? payload.new : p);
            } else if (payload.eventType === 'DELETE') {
              return prevParticipants.filter(p => p.id !== payload.old.id);
            }
            return prevParticipants;
          });
          // Stats will auto-update via useEffect watching participants state
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('✅ Subscribed to participants changes');
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('❌ Realtime subscription error:', status);
          setRealtimeStatus('error');
        }
      });
    
    const teamsSubscription = supabase
      .channel('teams-all-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'teams' },
        (payload) => {
          console.log('🔄 Team change:', payload.eventType, payload.new?.name || payload.old?.name);
          
          // Optimistic update - apply change immediately
          setTeams(prevTeams => {
            if (payload.eventType === 'INSERT') {
              return [...prevTeams, payload.new];
            } else if (payload.eventType === 'UPDATE') {
              return prevTeams.map(t => t.id === payload.new.id ? payload.new : t);
            } else if (payload.eventType === 'DELETE') {
              return prevTeams.filter(t => t.id !== payload.old.id);
            }
            return prevTeams;
          });
          // Stats will auto-update via useEffect watching teams state
        }
      )
      .subscribe();
    
    const checkInsSubscription = supabase
      .channel('check-ins-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'check_ins' },
        (payload) => {
          console.log('🔄 Check-in change:', payload.eventType);
          
          // Optimistic update - apply change immediately
          setCheckins(prevCheckins => {
            const newCheckins = { ...prevCheckins };
            if (payload.eventType === 'INSERT') {
              newCheckins[payload.new.participant_id] = payload.new.checked_in_at;
            } else if (payload.eventType === 'DELETE') {
              delete newCheckins[payload.old.participant_id];
            }
            return newCheckins;
          });
          // Stats will auto-update via useEffect watching checkins state
        }
      )
      .subscribe();
    
    // Cleanup subscriptions on unmount
    return () => {
      participantsSubscription.unsubscribe();
      teamsSubscription.unsubscribe();
      checkInsSubscription.unsubscribe();
    };
  }, []);

  async function loadData() {
    try {
      const participantsData = await getAllParticipants();
      const teamsData = await getAllTeams();
      const checkinsData = await getCheckins();
      
      setParticipants(participantsData || []);
      setTeams(teamsData || []);
      setCheckins(checkinsData || {});
      // Stats will auto-update via useEffect watching state changes
    } catch (error) {
      console.error('Error loading data:', error);
    }
  }

  function updateStats(participantsData, teamsData, checkinsData) {
    // Filter out spectators from all counts
    const nonSpectators = participantsData.filter(p => !p.is_spectator);
    
    // Count teams that are seeking additional members
    const teamsSeekingMembers = teamsData.filter(t => t.seeking_members).length;
    
    // Get list of teams that are seeking members
    const teamsSeekingIds = new Set(
      teamsData.filter(t => t.seeking_members).map(t => t.id)
    );
    
    // Count SEEKERS correctly:
    // 1. Individuals who registered solo and aren't on a team yet
    const individualsWithoutTeam = nonSpectators.filter(p => 
      p.seeking_team === true && 
      !p.team_id && 
      !p.is_team_lead && 
      !p.is_team_member
    ).length;
    
    // 2. Team members on teams that are still seeking additional members
    const teamMembersOnSeekingTeams = nonSpectators.filter(p =>
      p.team_id && teamsSeekingIds.has(p.team_id)
    ).length;
    
    // Total seekers = individuals + team members on seeking teams
    const totalSeekers = individualsWithoutTeam + teamMembersOnSeekingTeams;
    
    // Count checked-in participants
    const checkedInCount = Object.keys(checkinsData).length;
    
    // Log the count for debugging
    console.log('=== STATS DEBUG ===');
    console.log(`Total participants (including spectators): ${participantsData.length}`);
    console.log(`Non-spectators: ${nonSpectators.length}`);
    console.log(`Spectators: ${participantsData.filter(p => p.is_spectator).length}`);
    console.log(`\nSEEKERS BREAKDOWN:`);
    console.log(`  - Individuals without teams: ${individualsWithoutTeam}`);
    console.log(`  - Team members on seeking teams: ${teamMembersOnSeekingTeams}`);
    console.log(`  - TOTAL SEEKERS: ${totalSeekers}`);
    console.log(`\nOTHER STATS:`);
    console.log(`Team members: ${participantsData.filter(p => p.is_team_member).length}`);
    console.log(`Team leads: ${participantsData.filter(p => p.is_team_lead).length}`);
    console.log(`Total teams: ${teamsData.length}`);
    console.log(`Teams seeking members: ${teamsSeekingMembers}`);
    console.log('==================');
    
    setStats({
      totalParticipants: nonSpectators.length,
      totalTeams: teamsData.length,
      participantsWithoutTeam: totalSeekers, // This is the "Seekers" count shown in UI
      teamsSeekingMembers,
      checkedInCount
    });
  }

  async function handleImportCSV(file) {
    try {
      // Parse CSV
      const results = await new Promise((resolve, reject) => {
        Papa.parse(file, {
          header: true,
          complete: resolve,
          error: reject
        });
      });
      
      // Filter out empty rows
      const data = results.data.filter(row => row['Full Name'] && row['Full Name'].trim() !== '');
      
      // Import data to storage
      await importCSVDataToStorage(data);
      
      // Reload data
      await loadData();
      
      alert(`Import successful! ${data.length} records processed.`);
    } catch (error) {
      console.error('Error importing CSV:', error);
      alert('Failed to import CSV. Please check the format and try again.');
    }
  }
  
  // Handle exporting all data to a JSON file
  async function handleExportData() {
    try {
      // Get all data as JSON
      const jsonData = await exportAllData();
      
      // Create a download link
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      // Create download link and trigger click
      const link = document.createElement('a');
      link.href = url;
      
      // Format date for filename
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
      
      link.download = `buildathon-backup-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      
      // Clean up
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      alert('Backup exported successfully!');
    } catch (error) {
      console.error('Error exporting data:', error);
      alert('Failed to export data. Please try again.');
    }
  }
  
  // Handle exporting checked-in participants to CSV for accounting
  async function handleExportCheckedInCSV() {
    try {
      // Get checked-in participants CSV data
      const csvData = await exportCheckedInParticipantsCSV();
      
      // Create a download link
      const blob = new Blob([csvData], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      
      // Create download link and trigger click
      const link = document.createElement('a');
      link.href = url;
      
      // Format date for filename
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
      
      link.download = `buildathon-attendance-${dateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      
      // Clean up
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      alert('Attendance data exported successfully!');
    } catch (error) {
      console.error('Error exporting attendance data:', error);
      alert('Failed to export attendance data. Please try again.');
    }
  }
  
  // Handle resetting the database with double confirmation
  async function handleResetDatabase() {
    // First confirmation
    const firstConfirm = window.confirm(
      '⚠️ WARNING: Reset Database?\n\n' +
      'This will PERMANENTLY DELETE all data:\n' +
      '• All participants\n' +
      '• All teams\n' +
      '• All check-ins\n\n' +
      'This action CANNOT be undone!\n\n' +
      'Click OK to proceed to final confirmation.'
    );
    
    if (!firstConfirm) {
      return; // User cancelled
    }
    
    // Second confirmation - type DELETE
    const typedConfirmation = prompt(
      '🚨 FINAL CONFIRMATION 🚨\n\n' +
      'Type the word DELETE (all caps) to confirm:\n\n' +
      'This will erase ALL data from the database.\n' +
      'This action is PERMANENT and CANNOT be reversed.'
    );
    
    if (typedConfirmation !== 'DELETE') {
      alert('Reset cancelled. Database was not modified.');
      return;
    }
    
    // Execute reset
    try {
      const { supabase } = await import('../utils/supabase');
      
      // Delete all data from tables
      await supabase.from('check_ins').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('participants').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      
      // Reload data
      await loadData();
      
      alert('✅ Database reset complete!\n\nAll data has been deleted.');
      console.log('🗑️ Database reset successful');
    } catch (error) {
      console.error('Error resetting database:', error);
      alert('❌ Failed to reset database. Please try again or contact support.');
    }
  }

  // Handle importing data from a JSON backup file
  async function handleImportBackup(file) {
    try {
      // Read file contents
      const jsonData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsText(file);
      });
      
      // Confirm before proceeding
      if (!window.confirm('This will replace ALL current data with the backup. Are you sure you want to continue?')) {
        return;
      }
      
      // Import the data
      const result = await importAllData(jsonData);
      
      // Reload data
      await loadData();
      
      alert(`Backup restored successfully!\n${result.participants} participants\n${result.teams} teams\n${result.checkins} check-ins`);
    } catch (error) {
      console.error('Error importing backup:', error);
      alert(`Failed to import backup: ${error.message}`);
    }
  }

  function handleParticipantsChange(newParticipants, newCheckins) {
    setParticipants(newParticipants);
    
    // If newCheckins is provided, update the checkins state
    if (newCheckins) {
      setCheckins(newCheckins);
      // Update stats with the new checkins data
      updateStats(newParticipants, teams, newCheckins);
    } else {
      // Otherwise just update stats with existing checkins
      updateStats(newParticipants, teams, checkins);
    }
  }

  function handleTeamsChange(newTeams) {
    setTeams(newTeams);
    updateStats(participants, newTeams, checkins);
  }

  return (
    <div className="container mt-4">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h2>Buildathon Management Dashboard</h2>
        <div className="d-flex gap-2 align-items-center">
          {/* Realtime Connection Status */}
          <span className={`badge ${realtimeStatus === 'connected' ? 'bg-success' : realtimeStatus === 'error' ? 'bg-danger' : 'bg-warning'}`}>
            {realtimeStatus === 'connected' && '● Live'}
            {realtimeStatus === 'error' && '○ Disconnected'}
            {realtimeStatus === 'connecting' && '○ Connecting...'}
          </span>
          
          <button
            className="btn btn-outline-secondary"
            onClick={() => setShowStats(!showStats)}
          >
            {showStats ? 'Hide Stats' : 'Show Stats'}
          </button>
          
          {/* Data Import/Export Dropdown */}
          <div className="dropdown">
            <button 
              className="btn btn-primary dropdown-toggle" 
              type="button" 
              onClick={() => setShowDataMenu(!showDataMenu)}
              aria-expanded={showDataMenu}
            >
              Backup & Data Tools
            </button>
            <ul className={`dropdown-menu dropdown-menu-end ${showDataMenu ? 'show' : ''}`} style={{ minWidth: '200px' }}>
              <li>
                <div className="dropdown-header">Import Data</div>
              </li>
              <li>
                <button 
                  className="dropdown-item" 
                  type="button"
                  onClick={() => csvImportRef.current.click()}
                >
                  <i className="bi bi-file-earmark-spreadsheet me-2"></i>
                  Import from CSV
                </button>
              </li>
              <li>
                <button 
                  className="dropdown-item" 
                  type="button"
                  onClick={() => backupImportRef.current.click()}
                >
                  <i className="bi bi-file-earmark-arrow-up me-2"></i>
                  Restore from Backup
                </button>
              </li>
              <li><hr className="dropdown-divider" /></li>
              <li>
                <div className="dropdown-header">Export Data</div>
              </li>
              <li>
                <button 
                  className="dropdown-item" 
                  type="button"
                  onClick={handleExportData}
                >
                  <i className="bi bi-file-earmark-arrow-down me-2"></i>
                  Create Full Backup
                </button>
              </li>
              <li>
                <button 
                  className="dropdown-item" 
                  type="button"
                  onClick={handleExportCheckedInCSV}
                >
                  <i className="bi bi-file-earmark-text me-2"></i>
                  Export Check-ins for Accounting
                </button>
              </li>
              <li><hr className="dropdown-divider" /></li>
              <li>
                <div className="dropdown-header text-danger">Danger Zone</div>
              </li>
              <li>
                <button 
                  className="dropdown-item text-danger fw-bold" 
                  type="button"
                  onClick={handleResetDatabase}
                  title="Permanently delete all data from the database"
                >
                  <i className="bi bi-trash3 me-2"></i>
                  Reset Database
                </button>
              </li>
              <li><hr className="dropdown-divider" /></li>
              <li>
                <button 
                  className="dropdown-item" 
                  type="button"
                  onClick={() => setShowDataMenu(false)}
                >
                  <i className="bi bi-x-circle me-2"></i>
                  Close Menu
                </button>
              </li>
            </ul>
          </div>
          
          {/* Hidden file inputs */}
          <input
            type="file"
            ref={csvImportRef}
            className="d-none"
            accept=".csv"
            onChange={(e) => {
              if (e.target.files[0]) {
                handleImportCSV(e.target.files[0]);
                e.target.value = null; // Reset for future imports
              }
            }}
          />
          
          <input
            type="file"
            ref={backupImportRef}
            className="d-none"
            accept=".json"
            onChange={(e) => {
              if (e.target.files[0]) {
                handleImportBackup(e.target.files[0]);
                e.target.value = null; // Reset for future imports
              }
            }}
          />
        </div>
      </div>
      
      {/* Collapsible stats dashboard */}
      {showStats && (
        <div className="row mb-4 mt-3">
          <div className="col-md-3">
            <div className="card text-center h-100">
              <div className="card-body">
                <h5 className="card-title">Total Participants</h5>
                <p className="display-4">{stats.totalParticipants}</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card text-center h-100">
              <div className="card-body">
                <h5 className="card-title">Total Teams</h5>
                <p className="display-4">{stats.totalTeams}</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card text-center h-100">
              <div className="card-body">
                <h5 className="card-title">Seekers</h5>
                <p className="display-4">{stats.participantsWithoutTeam}</p>
                <p className="text-muted">Participants seeking a team</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card text-center h-100">
              <div className="card-body">
                <h5 className="card-title">Checked In</h5>
                <p className="display-4">{stats.checkedInCount}</p>
                <p className="text-muted">of {stats.totalParticipants} participants</p>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Compact stats always visible */}
      {!showStats && (
        <div className="alert alert-light mb-3">
          <div className="d-flex justify-content-between">
            <div><strong>Participants:</strong> {stats.totalParticipants}</div>
            <div><strong>Teams:</strong> {stats.totalTeams}</div>
            <div><strong>Seekers:</strong> {stats.participantsWithoutTeam}</div>
            <div><strong>Checked In:</strong> {stats.checkedInCount} / {stats.totalParticipants}</div>
          </div>
        </div>
      )}
      
      <ul className="nav nav-tabs mb-4">
        <li className="nav-item">
          <button 
            className={`nav-link ${activeTab === 'participants' ? 'active' : ''}`}
            onClick={() => setActiveTab('participants')}
          >
            Participants
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link ${activeTab === 'teams' ? 'active' : ''}`}
            onClick={() => setActiveTab('teams')}
          >
            Teams
          </button>
        </li>
      </ul>
      
      {activeTab === 'participants' && (
        <ParticipantManagement 
          onParticipantsChange={handleParticipantsChange}
          initialCheckins={checkins}
        />
      )}
      
      {activeTab === 'teams' && (
        <TeamManagement 
          onTeamsChange={handleTeamsChange} 
          onParticipantsChange={handleParticipantsChange}
          initialCheckins={checkins}
        />
      )}
    </div>
  );
}