// frontend/src/pages/FacultyDashboard.jsx
import React, { useState, useEffect } from 'react';
import useAuthStore from '../store/authStore';
import api from '../api';
import { 
  Shield, Check, X, MessageSquare, Calendar, 
  MapPin, Users, LogOut, Loader, RefreshCw, Layers,
  DollarSign, TrendingUp, Award, BarChart3, PieChart
} from 'lucide-react';
import socket from '../socket';

const FacultyDashboard = () => {
  const { user, logout } = useAuthStore();
  const [proposals, setProposals] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  
  // Active Filter Tab State Tracker ('PENDING', 'LIVE', 'REJECTED')
  const [activeTab, setActiveTab] = useState('PENDING');
  
  // Review Note State Object
  const [reviewNotes, setReviewNotes] = useState({});

  // Club Provisioning States
  const [newClubName, setNewClubName] = useState('');
  const [newClubCategory, setNewClubCategory] = useState('Technical');
  const [newClubLeaderEmail, setNewClubLeaderEmail] = useState('');
  const [newClubDesc, setNewClubDesc] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);

  // Leader Reassignment States
  const [reassigningClubId, setReassigningClubId] = useState(null);
  const [reassignEmail, setReassignEmail] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);

  const fetchFacultyData = async () => {
    try {
      setIsLoading(true);
      const [proposalsRes, clubsRes] = await Promise.all([
        api.get('/events/live'),
        api.get('/clubs')
      ]);
      
      if (proposalsRes.data && proposalsRes.data.data) {
        setProposals(proposalsRes.data.data.events || []);
      }
      if (clubsRes.data && clubsRes.data.data) {
        setClubs(clubsRes.data.data.clubs || []);
      }
    } catch (err) {
      console.error('Failed to query operational data matrices:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFacultyData();
  }, []);

  // Real-time Socket.IO Sync listeners
  useEffect(() => {
    socket.connect();

    socket.on('event_proposed', ({ event }) => {
      setProposals(prev => {
        if (prev.some(p => p._id === event._id)) return prev;
        return [event, ...prev];
      });
    });

    socket.on('event_reviewed', ({ event }) => {
      setProposals(prev => prev.map(p => p._id === event._id ? event : p));
      // Sync club budget shifts dynamically in background
      api.get('/clubs').then(res => {
        if (res.data && res.data.data) setClubs(res.data.data.clubs || []);
      }).catch(err => console.error('Failed to sync club roster details:', err));
    });

    socket.on('ticket_purchased', ({ eventId, remaining }) => {
      setProposals(prev => prev.map(p => {
        if (p._id === eventId) {
          return { ...p, ticketsSold: p.maxCapacity - remaining };
        }
        return p;
      }));
    });

    socket.on('attendance_marked', ({ eventId, studentIdentifier }) => {
      setProposals(prev => prev.map(p => {
        if (p._id === eventId) {
          const currentAttended = p.attendedStudents || [];
          if (!currentAttended.includes(studentIdentifier)) {
            return { ...p, attendedStudents: [...currentAttended, studentIdentifier] };
          }
        }
        return p;
      }));
    });

    return () => {
      socket.off('event_proposed');
      socket.off('event_reviewed');
      socket.off('ticket_purchased');
      socket.off('attendance_marked');
      socket.disconnect();
    };
  }, []);

  const handleWorkflowDecision = async (eventId, action) => {
    setProcessingId(eventId);
    const note = reviewNotes[eventId] || 'Validated and processed via Faculty oversight portal governance.';

    try {
      await api.patch(`/events/review/${eventId}`, {
        action, // 'APPROVE' or 'REJECT'
        reviewNote: note
      });

      // Instantly synchronize localized state layout arrays
      setProposals(prev => prev.map(p => 
        p._id === eventId 
          ? { ...p, status: action === 'APPROVE' ? 'LIVE' : 'REJECTED', reviewNote: note } 
          : p
      ));
      
      // Re-fetch data to sync club budgets spent
      fetchFacultyData();
      alert(`Workflow resolved to: ${action === 'APPROVE' ? 'LIVE' : 'REJECTED'}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit workflow resolution state parameter.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleNoteChange = (eventId, text) => {
    setReviewNotes(prev => ({ ...prev, [eventId]: text }));
  };

  const handleProvisionClub = async (e) => {
    e.preventDefault();
    setIsProvisioning(true);
    try {
      await api.post('/clubs', {
        name: newClubName,
        category: newClubCategory,
        description: newClubDesc,
        leaderEmail: newClubLeaderEmail
      });
      alert('Club provisioned successfully! Assigned leader privileges.');
      setNewClubName('');
      setNewClubLeaderEmail('');
      setNewClubDesc('');
      fetchFacultyData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to provision new campus club.');
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleReassignLeader = async (clubId) => {
    if (!reassignEmail.trim()) return;
    setIsReassigning(true);
    try {
      const res = await api.patch(`/clubs/${clubId}/leader`, {
        leaderEmail: reassignEmail.trim()
      });
      const updatedClub = res.data?.data?.club;
      if (updatedClub) {
        setClubs(prev => prev.map(c => c._id === clubId ? updatedClub : c));
      }
      alert(res.data?.message || 'Club leader reassigned successfully!');
      setReassigningClubId(null);
      setReassignEmail('');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reassign club leader.');
    } finally {
      setIsReassigning(false);
    }
  };

  // Filter matching items into their designated architectural segments
  const filteredProposals = proposals.filter(proposal => {
    const status = proposal.status ? String(proposal.status).toUpperCase() : 'PENDING_APPROVAL';
    if (activeTab === 'PENDING') return status === 'PENDING_APPROVAL';
    if (activeTab === 'LIVE') return status === 'LIVE';
    if (activeTab === 'REJECTED') return status === 'REJECTED';
    return false;
  });

  // Calculate Campus-wide Analytics Metrics
  const approvedProposals = proposals.filter(p => p.status === 'LIVE');
  const totalBudgetSpent = clubs.reduce((acc, c) => acc + (c.budget?.spent || 0), 0);
  const totalAllocatedBudget = clubs.reduce((acc, c) => acc + (c.budget?.allocated || 0), 0);
  const totalTicketsSold = approvedProposals.reduce((acc, p) => acc + (p.ticketsSold || 0), 0);
  
  // Sort clubs by approved event counts
  const getClubEventCount = (clubId) => {
    return approvedProposals.filter(p => p.club?._id === clubId || p.club === clubId).length;
  };

  const sortedClubsPerformance = [...clubs].sort((a, b) => getClubEventCount(b._id) - getClubEventCount(a._id));

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans flex flex-col">
      {/* 1. Global Navigation Bar */}
      <nav className="border-b border-slate-900 bg-slate-900/40 backdrop-blur-md sticky top-0 z-40 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-600/10 text-emerald-400 rounded-lg border border-emerald-500/20">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">ClubOS Faculty Oversight</h1>
            <p className="text-xs text-slate-400 font-mono">Dean Clearance Level: {user?.name || 'Faculty Overseer'}</p>
          </div>
        </div>
        <button 
          onClick={logout}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-red-500/10 hover:border-red-500/30 text-slate-400 hover:text-red-400 text-xs font-medium transition-all"
        >
          <LogOut className="h-4 w-4" /> Terminate Session
        </button>
      </nav>

      {/* 2. Main Layout Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 space-y-8 overflow-y-auto">
        
        {/* Welcome Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/20 border border-slate-900 p-6 rounded-3xl">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Oversight Dashboard & Clearance Console</h2>
            <p className="text-xs text-slate-400 mt-0.5">Review budget clearances, check club performance indices, and manage event proposal lifecycles.</p>
          </div>
          <button 
            onClick={fetchFacultyData}
            className="p-3 rounded-xl bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-400 hover:text-white transition-all shrink-0 self-start sm:self-center"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Oversight Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-widest">Campus-wide Budget Utilized</span>
              <DollarSign className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="text-3xl font-black text-emerald-400">₹ {totalBudgetSpent.toLocaleString('en-IN')}</div>
            <p className="text-[10px] text-slate-500">Of ₹ {totalAllocatedBudget.toLocaleString('en-IN')} Allocated limit</p>
          </div>

          <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-widest">Total Event Ticket Sales</span>
              <TrendingUp className="h-5 w-5 text-indigo-400" />
            </div>
            <div className="text-3xl font-extrabold text-white">{totalTicketsSold} Passes</div>
            <p className="text-[10px] text-slate-400">Across {approvedProposals.length} approved initiatives</p>
          </div>

          <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-widest">Active Campus Clubs</span>
              <Layers className="h-5 w-5 text-amber-400" />
            </div>
            <div className="text-3xl font-extrabold text-white">{clubs.length} Nodes</div>
            <p className="text-[10px] text-slate-500">Proposed and registered profiles</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* Left Columns: Approvals console */}
          <div className="lg:col-span-2 space-y-6">
            <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-indigo-400" /> Event Clearance Pipeline
            </h3>

            {/* Filter Tabs */}
            <div className="flex items-center p-1 bg-slate-900/60 border border-slate-900 rounded-xl max-w-xl">
              <button
                onClick={() => setActiveTab('PENDING')}
                className={`flex-1 text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-lg transition-all ${
                  activeTab === 'PENDING' 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Pending ({proposals.filter(p => (p.status || 'PENDING_APPROVAL').toUpperCase() === 'PENDING_APPROVAL').length})
              </button>
              <button
                onClick={() => setActiveTab('LIVE')}
                className={`flex-1 text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-lg transition-all ${
                  activeTab === 'LIVE' 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Approved ({proposals.filter(p => p.status === 'LIVE').length})
              </button>
              <button
                onClick={() => setActiveTab('REJECTED')}
                className={`flex-1 text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-lg transition-all ${
                  activeTab === 'REJECTED' 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Rejected ({proposals.filter(p => p.status === 'REJECTED').length})
              </button>
              <button
                onClick={() => setActiveTab('ANALYTICS')}
                className={`flex-1 text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-lg transition-all ${
                  activeTab === 'ANALYTICS' 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Analytics & Turnout
              </button>
            </div>

            {/* Catalog or Analytics Render Gate */}
            {isLoading ? (
              <div className="py-20 flex flex-col justify-center items-center gap-3 text-slate-500">
                <Loader className="h-7 w-7 animate-spin text-indigo-500" />
                <p className="text-xs font-mono">Syncing event schema databases...</p>
              </div>
            ) : activeTab === 'ANALYTICS' ? (
              <div className="space-y-8 animate-fadeIn">
                {/* 1. Budget Utilization Charting Section */}
                <div className="bg-slate-900/20 border border-slate-900 rounded-3xl p-6 space-y-6">
                  <h4 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-emerald-400" /> Club Budget Utilization (Allocated vs. Spent)
                  </h4>
                  <div className="space-y-5">
                    {clubs.map((club) => {
                      const allocated = club.budget?.allocated || 50000;
                      const spent = club.budget?.spent || 0;
                      const percent = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
                      const remaining = allocated - spent;
                      
                      const barColor = percent > 85 
                        ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.3)]' 
                        : percent > 50 
                          ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.3)]' 
                          : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)]';

                      return (
                        <div key={club._id} className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{club.name}</span>
                            <span className="text-slate-400 font-mono">
                              ₹{spent.toLocaleString('en-IN')} spent / ₹{allocated.toLocaleString('en-IN')} (Remaining: ₹{remaining.toLocaleString('en-IN')})
                            </span>
                          </div>
                          <div className="w-full bg-slate-950/60 rounded-full h-3 border border-slate-900/60 flex overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${barColor}`} 
                              style={{ width: `${Math.min(percent, 100)}%` }} 
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                            <span>Usage Percent</span>
                            <span className="font-bold">{percent}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Event Check-in Turnout Performance Section */}
                <div className="bg-slate-900/20 border border-slate-900 rounded-3xl p-6 space-y-6">
                  <h4 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-indigo-400" /> Event Attendance Turnout rates
                  </h4>
                  <div className="space-y-5">
                    {proposals.filter(p => p.status === 'LIVE').length === 0 ? (
                      <p className="text-xs text-slate-500 italic text-center py-6">No approved active events to track turnout.</p>
                    ) : (
                      proposals.filter(p => p.status === 'LIVE').map((event) => {
                        const registered = event.attendees ? event.attendees.length : 0;
                        const checkedIn = event.attendedStudents ? event.attendedStudents.length : 0;
                        const turnout = registered > 0 ? Math.round((checkedIn / registered) * 100) : 0;
                        
                        const turnoutColor = turnout > 80 
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)]' 
                          : turnout > 40 
                            ? 'bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.3)]' 
                            : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.3)]';

                        return (
                          <div key={event._id} className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <div>
                                <span className="font-bold text-white block">{event.title}</span>
                                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{event.club?.name || 'Club'}</span>
                              </div>
                              <span className="text-slate-400 font-mono">
                                {checkedIn} checked-in / {registered} registered
                              </span>
                            </div>
                            <div className="w-full bg-slate-950/60 rounded-full h-3 border border-slate-900/60 flex overflow-hidden">
                              <div 
                                className={`h-full rounded-full transition-all duration-500 ${turnoutColor}`} 
                                style={{ width: `${Math.min(turnout, 100)}%` }} 
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                              <span>Attendance Rate</span>
                              <span className="font-bold">{turnout}%</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            ) : filteredProposals.length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-3xl py-12 text-center text-slate-500 text-xs">
                No event listings found for the selected status tab.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredProposals.map((proposal) => {
                  const status = proposal.status ? String(proposal.status).toUpperCase() : 'PENDING_APPROVAL';
                  const isPending = status === 'PENDING_APPROVAL';

                  return (
                    <div 
                      key={proposal._id}
                      className="bg-slate-900/20 border border-slate-900 rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-3 flex-wrap">
                            <h4 className="text-base font-extrabold text-white tracking-tight">{proposal.title}</h4>
                            <span className="text-[10px] font-bold text-indigo-400 bg-indigo-500/5 px-2.5 py-0.5 rounded-lg border border-indigo-500/10 uppercase tracking-wider">
                              {proposal.club?.name || 'Club'}
                            </span>
                            {proposal.budgetRequested > 0 && (
                              <span className="text-[10px] font-mono text-amber-400 bg-amber-500/5 px-2.5 py-0.5 rounded-lg border border-amber-500/10">
                                ₹ {proposal.budgetRequested.toLocaleString('en-IN')} Requested
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">{proposal.description}</p>
                        </div>

                        {!isPending && (
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                            status === 'LIVE' 
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : 'bg-red-500/10 text-red-400 border border-red-500/20'
                          }`}>
                            {status === 'LIVE' ? 'Approved & Live' : 'Rejected'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-b border-slate-900/60 py-3 text-[11px] text-slate-400 font-mono">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-slate-500" /> {new Date(proposal.date).toLocaleDateString()}</span>
                        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-500" /> {proposal.venue}</span>
                        <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-slate-500" /> Capacity: {proposal.maxCapacity}</span>
                      </div>

                      {isPending ? (
                        <div className="pt-2 flex flex-col sm:flex-row items-center gap-4">
                          <div className="relative flex-1 w-full">
                            <MessageSquare className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
                            <input 
                              type="text"
                              value={reviewNotes[proposal._id] || ''}
                              onChange={(e) => handleNoteChange(proposal._id, e.target.value)}
                              placeholder="Review note justification / reason..."
                              className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-medium"
                            />
                          </div>
                          
                          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                            <button
                              onClick={() => handleWorkflowDecision(proposal._id, 'REJECT')}
                              disabled={processingId !== null}
                              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-950/20 border border-red-900/30 hover:bg-red-900/40 text-red-400 text-xs font-bold transition-all"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => handleWorkflowDecision(proposal._id, 'APPROVE')}
                              disabled={processingId !== null}
                              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/10 transition-all"
                            >
                              Approve
                            </button>
                          </div>
                        </div>
                      ) : (
                        proposal.reviewNote && (
                          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-900 text-xs text-slate-400 flex items-start gap-2">
                            <MessageSquare className="h-4 w-4 text-slate-600 mt-0.5 shrink-0" />
                            <p><span className="font-bold text-slate-500">Review Note:</span> {proposal.reviewNote}</p>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Top Performing Clubs overview */}
          <div className="space-y-6">
            <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Award className="h-5 w-5 text-indigo-400" /> Club Performance Index
            </h3>

            <div className="bg-slate-900/20 border border-slate-900 rounded-3xl p-5 space-y-4">
              {isLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader className="h-5 w-5 animate-spin text-indigo-500" />
                </div>
              ) : sortedClubsPerformance.length === 0 ? (
                <p className="text-xs text-slate-500 italic text-center">No clubs registered.</p>
              ) : (
                <div className="space-y-3">
                  {sortedClubsPerformance.map((club, idx) => {
                    const approvedCount = getClubEventCount(club._id);
                    const remainingBudget = club.budget ? club.budget.allocated - club.budget.spent : 50000;

                    return (
                      <div 
                        key={club._id} 
                        className="bg-slate-950/60 border border-slate-900 p-4 rounded-2xl space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-indigo-400 font-bold uppercase tracking-wider">{club.category}</span>
                          <span className="text-[10px] text-slate-500 font-bold font-mono">Rank #{idx+1}</span>
                        </div>
                        
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-extrabold text-white truncate">{club.name}</h4>
                          <span className="text-xs font-extrabold text-indigo-400 shrink-0">{approvedCount} Live {approvedCount === 1 ? 'Event' : 'Events'}</span>
                        </div>

                        <div className="pt-2 border-t border-slate-900/60 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>Remaining Budget:</span>
                          <span className="font-bold text-slate-200">₹ {remainingBudget.toLocaleString('en-IN')}</span>
                        </div>

                        <div className="pt-2 border-t border-slate-900/60 space-y-2">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span className="truncate max-w-[160px]" title={club.leader?.email || club.leaderEmail || ''}>
                              Leader: <span className="text-slate-200 font-semibold">{club.leader?.email || club.leaderEmail || 'Unassigned'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setReassigningClubId(reassigningClubId === club._id ? null : club._id);
                                setReassignEmail(club.leader?.email || club.leaderEmail || '');
                              }}
                              className="text-indigo-400 hover:text-indigo-300 font-bold shrink-0 cursor-pointer"
                            >
                              {reassigningClubId === club._id ? 'Cancel' : 'Reassign'}
                            </button>
                          </div>

                          {reassigningClubId === club._id && (
                            <div className="flex gap-1.5">
                              <input
                                type="email"
                                value={reassignEmail}
                                onChange={(e) => setReassignEmail(e.target.value)}
                                placeholder="New leader email..."
                                className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                disabled={isReassigning || !reassignEmail.trim()}
                                onClick={() => handleReassignLeader(club._id)}
                                className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[10px] font-bold rounded-lg shrink-0 cursor-pointer"
                              >
                                {isReassigning ? '...' : 'Save'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Provision Campus Club */}
            <div className="bg-slate-900/20 border border-slate-900 rounded-3xl p-5 space-y-4">
              <h3 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-400" /> Provision Campus Club
              </h3>
              
              <form onSubmit={handleProvisionClub} className="space-y-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Club Name</label>
                  <input
                    type="text"
                    required
                    value={newClubName}
                    onChange={(e) => setNewClubName(e.target.value)}
                    placeholder="e.g. Google Developer Group"
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition-all font-medium"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Category</label>
                    <select
                      value={newClubCategory}
                      onChange={(e) => setNewClubCategory(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-emerald-500 transition-all font-medium"
                    >
                      <option value="Technical">Technical</option>
                      <option value="Cultural">Cultural</option>
                      <option value="Sports">Sports</option>
                      <option value="Social">Social</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Leader Email</label>
                    <input
                      type="email"
                      required
                      value={newClubLeaderEmail}
                      onChange={(e) => setNewClubLeaderEmail(e.target.value)}
                      placeholder="leader@univ.edu"
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition-all font-medium"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Description</label>
                  <textarea
                    required
                    rows="2"
                    value={newClubDesc}
                    onChange={(e) => setNewClubDesc(e.target.value)}
                    placeholder="Brief description of the club domain and objective..."
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition-all resize-none font-medium"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isProvisioning}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider py-2.5 rounded-xl transition-all shadow-lg shadow-emerald-600/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isProvisioning ? (
                    <Loader className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>Provision Club</>
                  )}
                </button>
              </form>
            </div>
          </div>

        </div>

      </main>
    </div>
  );
};

export default FacultyDashboard;