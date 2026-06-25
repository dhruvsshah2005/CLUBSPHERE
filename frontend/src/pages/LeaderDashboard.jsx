// frontend/src/pages/LeaderDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import api from '../api';
import { 
  Plus, Calendar, Users, Award, MapPin, DollarSign,
  TrendingUp, LogOut, CheckCircle, AlertCircle, Clock, XCircle, 
  MessageSquare, Wallet, ChevronDown, ChevronUp, Sparkles, Loader2, QrCode,
  Settings, Layers, KanbanSquare, Check, X, ShieldAlert, CalendarClock
} from 'lucide-react';
import socket from '../socket';

const LeaderDashboard = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [wallet, setWallet] = useState({ name: 'Loading...', allocated: 0, spent: 0 });
  const [clubProfile, setClubProfile] = useState(null);

  const [activeTab, setActiveTab] = useState('events'); // 'events', 'recruitment', 'kanban'
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState(null);
  
  // QR code display modal
  const [displayQrEvent, setDisplayQrEvent] = useState(null);
  
  // Interview details modal
  const [schedulingApp, setSchedulingApp] = useState(null);
  const [interviewDate, setInterviewDate] = useState('');
  const [interviewLocation, setInterviewLocation] = useState('');
  const [interviewNotes, setInterviewNotes] = useState('');

  // Event Form State Parameters
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [venue, setVenue] = useState('');
  const [maxCapacity, setMaxCapacity] = useState('');
  const [budgetRequested, setBudgetRequested] = useState('');
  const [ticketPrice, setTicketPrice] = useState('');
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });
  
  // AI Generator state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCategory, setAiCategory] = useState('Technical');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Recruitment Settings Form Parameters
  const [recruitmentActive, setRecruitmentActive] = useState(false);
  const [formFields, setFormFields] = useState([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState('text');
  const [newFieldRequired, setNewFieldRequired] = useState(true);

  const currentLeaderName = user?.name || 'Dhruv Shah';

  const hasUnsavedChanges = 
    recruitmentActive !== (clubProfile?.recruitmentActive || false) || 
    JSON.stringify(formFields) !== JSON.stringify(clubProfile?.recruitmentFormFields || []);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      if (activeTab === 'events') {
        const [proposalsRes, walletRes] = await Promise.all([
          api.get('/events/my-proposals'),
          api.get('/events/my-club-wallet')
        ]);
        if (proposalsRes.data && proposalsRes.data.data) {
          setEvents(proposalsRes.data.data.events || proposalsRes.data.data);
        }
        if (walletRes.data && walletRes.data.data) {
          setWallet(walletRes.data.data);
        }
      } else if (activeTab === 'recruitment') {
        // Directly fetch the leader's own club profile — no searching through all clubs
        const response = await api.get('/clubs/my-club');
        if (response.data && response.data.data) {
          const myClub = response.data.data.club;
          setClubProfile(myClub);
          setRecruitmentActive(myClub.recruitmentActive || false);
          setFormFields(myClub.recruitmentFormFields || []);
        }
      } else if (activeTab === 'kanban') {
        const [appRes, walletRes] = await Promise.all([
          api.get('/recruitment/applicants'),
          api.get('/events/my-club-wallet')
        ]);
        if (appRes.data && appRes.data.data) {
          setApplicants(appRes.data.data.applications || []);
        }
        if (walletRes.data && walletRes.data.data) {
          setWallet(walletRes.data.data);
        }
      }
    } catch (err) {
      console.error('Failed to sync leader dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [activeTab]);

  // Real-time Socket.IO Sync listeners
  useEffect(() => {
    socket.connect();

    socket.on('event_reviewed', ({ event }) => {
      setEvents(prevEvents => prevEvents.map(e => e._id === event._id ? event : e));
      if (activeTab === 'events') {
        api.get('/events/my-club-wallet').then(res => {
          if (res.data && res.data.data) setWallet(res.data.data);
        }).catch(err => console.error('Failed to update wallet metrics:', err));
      }
    });

    socket.on('application_submitted', ({ clubId, application }) => {
      // Check if it belongs to this leader's club
      if (clubProfile && clubId === clubProfile._id) {
        setApplicants(prev => {
          if (prev.some(a => a._id === application._id)) return prev;
          return [application, ...prev];
        });
      } else {
        // Fallback check: fetch club if profile is not loaded locally
        api.get('/clubs/my-club').then(res => {
          if (res.data && res.data.data && res.data.data.club._id === clubId) {
            setApplicants(prev => {
              if (prev.some(a => a._id === application._id)) return prev;
              return [application, ...prev];
            });
          }
        }).catch(err => console.error('Failed to match club for application:', err));
      }
    });

    socket.on('ticket_purchased', ({ eventId, remaining }) => {
      setEvents(prevEvents => prevEvents.map(e => {
        if (e._id === eventId) {
          return { ...e, ticketsSold: e.maxCapacity - remaining };
        }
        return e;
      }));
    });

    return () => {
      socket.off('event_reviewed');
      socket.off('application_submitted');
      socket.off('ticket_purchased');
      socket.disconnect();
    };
  }, [clubProfile, activeTab]);

  // AI Coprocessor Generation Handler
  const handleAIGenerate = async () => {
    if (!aiPrompt) {
      alert('Please provide a brief prompt for the AI to optimize.');
      return;
    }
    
    setIsAiLoading(true);
    try {
      const response = await api.post('/ai/generate-event', {
        briefPrompt: aiPrompt,
        category: aiCategory
      });
      
      if (response.data && response.data.data) {
        const { description: aiDesc, agenda, rules, suggestedTags } = response.data.data;
        
        // Assemble rules & timeline into description box cleanly
        const rulesText = (rules || []).map(r => `• ${r}`).join('\n');
        const formattedDesc = `${aiDesc}\n\n### AGENDA / TIMELINE\n${agenda}\n\n### EVENT RULES\n${rulesText}\n\nTags: ${(suggestedTags || []).join(', ')}`;
        
        setDescription(formattedDesc);
        setTitle(aiPrompt.substring(0, 40)); // Autofill title prefix
        alert('✨ Event schema successfully generated and structured by Gemini AI Coprocessor.');
      }
    } catch (err) {
      console.error(err);
      alert('AI generator failed to construct event model. Please try again.');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Create Event Proposal
  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setStatusMsg({ type: '', text: '' });
    setActionLoading(true);

    if (!title || !description || !date || !venue || !maxCapacity) {
      setActionLoading(false);
      return setStatusMsg({ type: 'error', text: 'Please fill out all operational event variables.' });
    }

    try {
      await api.post('/events/propose', {
        title,
        description,
        date,
        venue,
        maxCapacity: Number(maxCapacity),
        budgetRequested: Number(budgetRequested) || 0,
        ticketPrice: Number(ticketPrice) || 0
      });

      setStatusMsg({ type: 'success', text: 'Event Proposal successfully committed. Awaiting Faculty approval.' });
      
      setTitle('');
      setDescription('');
      setDate('');
      setVenue('');
      setMaxCapacity('');
      setBudgetRequested('');
      setTicketPrice('');
      setAiPrompt('');
      
      fetchDashboardData();
      setTimeout(() => { setIsModalOpen(false); setStatusMsg({ type: '', text: '' }); }, 2000);
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to submit proposal.';
      setStatusMsg({ type: 'error', text: errMsg });
    } finally {
      setActionLoading(false);
    }
  };

  // Add field to questionnaire builder with input validation and duplication protection
  const handleAddField = () => {
    const trimmedLabel = newFieldLabel.trim();
    if (!trimmedLabel) {
      alert('⚠️ Question label cannot be empty. Please specify a label/question.');
      return;
    }
    
    const isDuplicate = formFields.some(
      (field) => field.label.toLowerCase() === trimmedLabel.toLowerCase()
    );
    if (isDuplicate) {
      alert(`⚠️ A question with the label "${trimmedLabel}" already exists. Please use a unique label.`);
      return;
    }

    setFormFields([...formFields, {
      label: trimmedLabel,
      fieldType: newFieldType,
      required: newFieldRequired
    }]);
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldRequired(true);
  };

  // Move a questionnaire field up or down inside the list
  const handleMoveField = (idx, direction) => {
    const newFields = [...formFields];
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    
    // Bounds check
    if (targetIdx < 0 || targetIdx >= newFields.length) return;
    
    // Swap elements
    [newFields[idx], newFields[targetIdx]] = [newFields[targetIdx], newFields[idx]];
    setFormFields(newFields);
  };

  // Remove field from questionnaire builder
  const handleRemoveField = (idx) => {
    setFormFields(formFields.filter((_, i) => i !== idx));
  };

  // Save Recruitment Settings
  const handleSaveRecruitmentSettings = async () => {
    setActionLoading(true);
    try {
      await api.patch('/clubs/recruitment', {
        recruitmentActive,
        recruitmentFormFields: formFields
      });
      alert('⚙️ Recruitment settings saved and updated successfully.');
      fetchDashboardData();
    } catch (err) {
      alert('Failed to update recruitment settings.');
    } finally {
      setActionLoading(false);
    }
  };

  // Advance Kanban candidate status
  const handleUpdateApplicantStatus = async (appId, newStatus, details = null) => {
    setActionLoading(true);
    try {
      const payload = { status: newStatus };
      if (details) payload.interviewDetails = details;
      
      await api.patch(`/recruitment/review/${appId}`, payload);
      alert(`Candidate status updated to: ${newStatus}`);
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to advance applicant status.');
    } finally {
      setActionLoading(false);
    }
  };

  // Schedule Interview Form submission
  const handleScheduleSubmit = (e) => {
    e.preventDefault();
    if (!schedulingApp) return;

    const details = {
      date: interviewDate,
      location: interviewLocation,
      notes: interviewNotes
    };

    handleUpdateApplicantStatus(schedulingApp._id, 'INTERVIEW_SCHEDULED', details);
    setSchedulingApp(null);
    setInterviewDate('');
    setInterviewLocation('');
    setInterviewNotes('');
  };

  const toggleAttendeesTray = (eventId) => {
    setExpandedEventId(expandedEventId === eventId ? null : eventId);
  };

  const totalRemainingBudget = wallet.allocated - wallet.spent;

  // Kanban Board Columns Definition
  const kanbanColumns = [
    { key: 'APPLIED', title: 'Applied', color: 'border-indigo-500/20 text-indigo-400 bg-indigo-500/5' },
    { key: 'SHORTLISTED', title: 'Shortlisted', color: 'border-blue-500/20 text-blue-400 bg-blue-500/5' },
    { key: 'INTERVIEW_SCHEDULED', title: 'Interviews', color: 'border-amber-500/20 text-amber-400 bg-amber-500/5' },
    { key: 'ACCEPTED', title: 'Accepted', color: 'border-emerald-500/20 text-emerald-400 bg-emerald-500/5' },
    { key: 'REJECTED', title: 'Rejected', color: 'border-red-500/20 text-red-400 bg-red-500/5' }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans flex flex-col md:flex-row">
      
      {/* 1. Left Sidebar Navigation Panel */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-900 bg-slate-950/40 backdrop-blur-md flex flex-col shrink-0">
        <div className="p-6 border-b border-slate-900 flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-xl shadow-lg shadow-indigo-600/15">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight uppercase">ClubOS Exec</h1>
            <p className="text-[10px] text-slate-500 font-mono">Leader Node Control</p>
          </div>
        </div>

        {/* User Card */}
        <div className="p-6 border-b border-slate-900">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center font-bold text-indigo-400">
              {currentLeaderName.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs font-bold text-white truncate">{currentLeaderName}</h4>
              <p className="text-[10px] text-slate-500 truncate">{wallet.name || 'Executive Node'}</p>
            </div>
          </div>
        </div>

        {/* Nav Links */}
        <nav className="p-4 flex-1 space-y-1">
          <button
            onClick={() => setActiveTab('events')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'events' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <Calendar className="h-4 w-4" /> Events & Wallet
          </button>
          <button
            onClick={() => setActiveTab('recruitment')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'recruitment' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <Settings className="h-4 w-4" /> Recruitment Drive
          </button>
          <button
            onClick={() => setActiveTab('kanban')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'kanban' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <KanbanSquare className="h-4 w-4" /> Screening Kanban
          </button>
        </nav>

        {/* Portal Switch Option (Only for Club Leaders) */}
        {user?.role === 'club_leader' && (
          <div className="p-4 border-t border-slate-900/60 pb-0">
            <button 
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-600/10 border border-indigo-500/20 hover:bg-indigo-500 hover:text-white text-indigo-400 text-xs font-bold transition-all shadow-inner"
            >
              <Layers className="h-4 w-4" /> Go to Student Portal
            </button>
          </div>
        )}

        {/* Exit Option */}
        <div className="p-4 border-t border-slate-900">
          <button 
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-red-500/10 hover:border-red-500/20 text-slate-400 hover:text-red-400 text-xs font-bold transition-all"
          >
            <LogOut className="h-4 w-4" /> Terminate Session
          </button>
        </div>
      </aside>

      {/* 2. Main Work View Area */}
      <main className="flex-1 p-6 md:p-8 space-y-8 overflow-y-auto max-h-screen">
        
        {/* TAB: EVENTS & WALLET */}
        {activeTab === 'events' && (
          <div className="space-y-8 animate-fadeIn">
            {/* Top Bar actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/20 border border-slate-900 p-6 rounded-3xl">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Executive Dashboard</h2>
                <p className="text-xs text-slate-400 mt-0.5">Welcome back, {currentLeaderName}. Propose events and manage club resource ledgers.</p>
              </div>
              <button
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider px-4 py-3 rounded-xl transition-all shadow-lg shadow-indigo-600/15 self-start sm:self-center shrink-0"
              >
                <Plus className="h-4 w-4" /> Propose New Event
              </button>
            </div>

            {/* Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-widest">Total Proposals</span>
                  <Calendar className="h-5 w-5 text-indigo-400" />
                </div>
                <div className="text-3xl font-extrabold">{events.length}</div>
                <p className="text-[10px] text-slate-400 flex items-center gap-1"><TrendingUp className="h-3 w-3 text-emerald-400" /> Event ledger active</p>
              </div>

              <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-widest">Remaining Wallet (₹)</span>
                  <Wallet className="h-5 w-5 text-emerald-400" />
                </div>
                <div className="text-3xl font-black text-emerald-400">₹ {totalRemainingBudget.toLocaleString('en-IN')}</div>
                <p className="text-[10px] text-slate-500">Allocated limit: ₹ {wallet.allocated.toLocaleString('en-IN')}</p>
              </div>

              <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 space-y-2 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-widest">Spent Budget</span>
                  <DollarSign className="h-5 w-5 text-amber-400" />
                </div>
                <div className="text-3xl font-extrabold text-slate-300">₹ {wallet.spent.toLocaleString('en-IN')}</div>
                <p className="text-[10px] text-slate-500">Approved Faculty drawdowns</p>
              </div>
            </div>

            {/* Proposals Logs */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold tracking-tight">Proposal Deployment Manifest Logs</h3>
              
              {isLoading ? (
                <div className="py-12 flex justify-center items-center">
                  <Loader2 className="h-6 w-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : events.length === 0 ? (
                <div className="border border-dashed border-slate-800 rounded-2xl py-12 text-center text-slate-500 text-xs">
                  No event proposals created yet. Click "Propose New Event" to start.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {events.map((event) => {
                    const isLive = String(event.status).toUpperCase() === 'LIVE';
                    const attendeeCount = event.attendees ? event.attendees.length : 0;
                    const isExpanded = expandedEventId === event._id;

                    const statusBadgeClass = {
                      LIVE: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
                      PENDING_APPROVAL: 'bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse',
                      REJECTED: 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }[event.status] || 'bg-slate-500/10 text-slate-400 border border-slate-500/20';

                    return (
                      <div 
                        key={event._id} 
                        className="bg-slate-900/20 border border-slate-900 rounded-2xl p-6 hover:border-slate-850 transition-all flex flex-col gap-4"
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="space-y-2 max-w-2xl">
                            <div className="flex flex-wrap items-center gap-3">
                              <h4 className="text-base font-extrabold text-white tracking-tight">{event.title}</h4>
                              <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${statusBadgeClass}`}>
                                {event.status === 'PENDING_APPROVAL' ? 'Pending Review' : event.status}
                              </span>
                              {event.budgetRequested > 0 && (
                                <span className="text-[10px] font-mono text-amber-400 bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10">
                                  ₹ {event.budgetRequested.toLocaleString('en-IN')} Requested
                                </span>
                              )}
                            </div>
                            
                            <p className="text-xs text-slate-400 leading-relaxed">{event.description}</p>
                            
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500 font-mono">
                              <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {new Date(event.date).toLocaleDateString()}</span>
                              <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {event.venue}</span>
                              <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Max Cap: {event.maxCapacity}</span>
                              {event.ticketPrice > 0 && <span className="text-emerald-400 font-semibold">Price: ₹ {event.ticketPrice}</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 self-start md:self-center shrink-0">
                            {isLive && (
                              <button
                                onClick={() => setDisplayQrEvent(event)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-[10px] font-bold uppercase tracking-wider text-indigo-400 hover:text-indigo-300 rounded-xl transition-all"
                              >
                                <QrCode className="h-3.5 w-3.5" /> Display QR
                              </button>
                            )}
                            
                            {isLive && (
                              <button
                                onClick={() => toggleAttendeesTray(event._id)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white rounded-xl transition-all"
                              >
                                <Users className="h-3.5 w-3.5" /> Attendees ({attendeeCount})
                                {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Faculty Review Notes */}
                        {event.reviewNote && (
                          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-900 text-xs text-slate-400 flex items-start gap-2">
                            <MessageSquare className="h-4 w-4 text-slate-600 mt-0.5 shrink-0" />
                            <div>
                              <span className="font-bold text-slate-500">Review Note: </span>
                              <span>{event.reviewNote}</span>
                            </div>
                          </div>
                        )}

                        {/* Slide open attendee roster */}
                        {isLive && isExpanded && (
                          <div className="mt-2 p-4 bg-slate-950 border border-slate-850 rounded-xl space-y-3 animate-fadeIn">
                            <div className="border-b border-slate-900 pb-2 flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Live Seat Allocation Manifest</span>
                              <span className="text-[10px] font-mono text-slate-600">Capacity Load: {attendeeCount} / {event.maxCapacity}</span>
                            </div>
                            
                            {attendeeCount === 0 ? (
                              <p className="text-xs text-slate-600 py-2 italic">No students registered yet.</p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                {event.attendees.map((student, idx) => {
                                  const attended = event.attendedStudents && event.attendedStudents.includes(student);
                                  return (
                                    <div 
                                      key={idx} 
                                      className="bg-slate-900/40 border border-slate-900/60 p-2.5 rounded-xl flex items-center justify-between text-xs font-semibold text-slate-300"
                                    >
                                      <span className="truncate">{student}</span>
                                      <span className={`h-2 w-2 rounded-full ${attended ? 'bg-emerald-500 animate-pulse' : 'bg-slate-800'}`} title={attended ? 'Attended' : 'Absent'} />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: RECRUITMENT DRIVE BUILDER */}
        {activeTab === 'recruitment' && (
          <div className="space-y-8 animate-fadeIn max-w-2xl">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight">Recruitment settings</h2>
              <p className="text-xs text-slate-400">Toggle drive status and configure custom dynamic questions for applicant screening.</p>
            </div>

            {isLoading ? (
              <div className="py-12 flex justify-center items-center">
                <Loader2 className="h-6 w-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : !clubProfile ? (
              <div className="p-6 border border-slate-900 rounded-3xl bg-slate-950/60 text-slate-500 text-xs italic text-center">
                Could not locate club profile configuration context. Please verify node authorization.
              </div>
            ) : (
              <div className="bg-slate-900/20 border border-slate-900 rounded-3xl p-6 space-y-6">
                
                {/* Active drive toggle */}
                <div className="flex items-center justify-between p-4 bg-slate-950 rounded-2xl border border-slate-900">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">Recruitment Drive Status</h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">Toggle this node to open/close applicant submission gates.</p>
                  </div>
                  <button
                    onClick={() => setRecruitmentActive(!recruitmentActive)}
                    className={`px-4 py-2 text-[10px] font-bold uppercase tracking-wider rounded-xl transition-all ${
                      recruitmentActive 
                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/15' 
                        : 'bg-slate-900 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {recruitmentActive ? 'DRIVES OPEN' : 'DRIVES CLOSED'}
                  </button>
                </div>

                {/* Questionnaire Builder */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Application Questionnaire fields</h4>
                    {hasUnsavedChanges && (
                      <span className="text-[10px] text-amber-400 font-bold bg-amber-500/5 px-2 py-0.5 rounded-full border border-amber-500/10 animate-pulse">
                        Unsaved configuration updates
                      </span>
                    )}
                  </div>
                  
                  {/* Current fields list */}
                  <div className="space-y-2">
                    {formFields.length === 0 ? (
                      <div className="p-6 border border-dashed border-slate-800 rounded-2xl bg-slate-950/20 text-center">
                        <p className="text-xs text-slate-500 italic">No custom questions added yet. Candidates will apply without a questionnaire.</p>
                      </div>
                    ) : (
                      formFields.map((field, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 bg-slate-950/60 border border-slate-900 rounded-xl gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-white truncate">{field.label}</span>
                              {field.required && <span className="text-[9px] uppercase font-bold text-red-400 bg-red-500/5 px-1.5 py-0.5 rounded border border-red-500/10">Required</span>}
                            </div>
                            <span className="text-[9px] text-slate-500 font-mono uppercase mt-0.5 block">Type: {field.fieldType}</span>
                          </div>
                          
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Reorder Buttons */}
                            <button
                              type="button"
                              onClick={() => handleMoveField(idx, 'up')}
                              disabled={idx === 0}
                              className="p-1 text-slate-500 hover:text-white disabled:opacity-30 disabled:pointer-events-none rounded transition-all hover:bg-slate-900"
                              title="Move Question Up"
                            >
                              <ChevronUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveField(idx, 'down')}
                              disabled={idx === formFields.length - 1}
                              className="p-1 text-slate-500 hover:text-white disabled:opacity-30 disabled:pointer-events-none rounded transition-all hover:bg-slate-900"
                              title="Move Question Down"
                            >
                              <ChevronDown className="h-4 w-4" />
                            </button>
                            {/* Remove button */}
                            <button
                              type="button"
                              onClick={() => handleRemoveField(idx)}
                              className="p-1 text-slate-500 hover:text-red-400 rounded transition-all hover:bg-slate-900"
                              title="Remove Question"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Field Inputs */}
                  <div className="p-4 bg-slate-950/40 border border-slate-900/60 rounded-2xl space-y-4">
                    <h5 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Append questionnaire field</h5>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] text-slate-500 uppercase font-bold mb-1">Field Label / Question</label>
                        <input
                          type="text"
                          value={newFieldLabel}
                          onChange={(e) => setNewFieldLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddField();
                            }
                          }}
                          placeholder="e.g. GitHub Repository Link"
                          className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-650 focus:outline-none"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-[10px] text-slate-500 uppercase font-bold mb-1">Field Type</label>
                        <select
                          value={newFieldType}
                          onChange={(e) => setNewFieldType(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2 px-3 text-xs text-white focus:outline-none cursor-pointer"
                        >
                          <option value="text">Text Input (Short)</option>
                          <option value="textarea">Textarea (Long Answer)</option>
                          <option value="url">URL Link (GitHub/Portfolio)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <label className="flex items-center gap-2 text-xs text-slate-400 font-bold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={newFieldRequired}
                          onChange={(e) => setNewFieldRequired(e.target.checked)}
                          className="rounded border-slate-800 text-indigo-650 focus:ring-0 bg-slate-950 cursor-pointer"
                        />
                        Require input verification
                      </label>
                      
                      <button
                        type="button"
                        onClick={handleAddField}
                        className="px-4 py-2 bg-indigo-600/15 hover:bg-indigo-600 border border-indigo-500/20 text-indigo-400 hover:text-white rounded-xl text-xs font-bold transition-all shadow-inner"
                      >
                        Append Question
                      </button>
                    </div>
                  </div>
                </div>

                {/* Unsaved Changes Banner Notice */}
                {hasUnsavedChanges && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center gap-2.5 text-amber-400 text-xs animate-fadeIn">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>You have unsaved changes. Remember to click <strong>Commit settings updates</strong> to apply them.</span>
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="button"
                  onClick={handleSaveRecruitmentSettings}
                  disabled={actionLoading}
                  className={`w-full py-3 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 ${
                    hasUnsavedChanges 
                      ? 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/40 ring-2 ring-indigo-400 animate-pulse' 
                      : 'bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 shadow-indigo-600/10'
                  }`}
                >
                  {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Commit settings updates'}
                </button>

              </div>
            )}
          </div>
        )}

        {/* TAB: SCREENING KANBAN BOARD */}
        {activeTab === 'kanban' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/20 border border-slate-900 p-6 rounded-3xl">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight">Candidate Screening Pipeline</h2>
                <p className="text-xs text-slate-400">Review, shortlist, schedule interviews, and accept members into your club.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border ${
                  clubProfile?.recruitmentActive
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-slate-900 text-slate-500 border-slate-800'
                }`}>
                  Drive: {clubProfile?.recruitmentActive ? 'Open' : 'Closed'}
                </span>
              </div>
            </div>

            {/* Pipeline Summary Stats */}
            {!isLoading && applicants.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {kanbanColumns.map((col) => {
                  const count = applicants.filter(a => a.status === col.key).length;
                  return (
                    <div key={col.key} className={`bg-slate-900/20 border ${col.color} rounded-2xl p-4 text-center space-y-1`}>
                      <div className="text-2xl font-extrabold">{count}</div>
                      <div className="text-[9px] font-bold uppercase tracking-widest opacity-80">{col.title}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {isLoading ? (
              <div className="py-20 flex justify-center items-center">
                <Loader2 className="h-6 w-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : applicants.length === 0 ? (
              <div className="border border-dashed border-slate-900 rounded-3xl py-16 text-center space-y-3">
                <Users className="h-10 w-10 text-slate-700 mx-auto" />
                <p className="text-slate-500 text-sm font-bold">No Applications Yet</p>
                <p className="text-slate-600 text-xs">Open your recruitment drive from the "Recruitment Drive" tab to start receiving applications.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start overflow-x-auto pb-4">
                {kanbanColumns.map((col) => {
                  const colApplicants = applicants.filter(app => app.status === col.key);

                  return (
                    <div 
                      key={col.key} 
                      className={`bg-slate-900/10 border ${col.color} rounded-2xl p-4 flex flex-col gap-3 min-w-[240px]`}
                    >
                      {/* Column Header */}
                      <div className="border-b border-slate-800/50 pb-2.5 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-white tracking-tight">{col.title}</span>
                        <span className="px-2 py-0.5 bg-slate-950/60 border border-slate-800 rounded-lg text-[10px] font-mono text-slate-400">{colApplicants.length}</span>
                      </div>

                      {/* Applicants List */}
                      <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-0.5">
                        {colApplicants.length === 0 ? (
                          <div className="text-[10px] text-slate-600 py-6 text-center italic">Empty</div>
                        ) : (
                          colApplicants.map((app) => (
                            <div 
                              key={app._id} 
                              className="bg-slate-950/80 border border-slate-800/60 rounded-xl p-3 space-y-2.5 hover:border-slate-700 transition-all"
                            >
                              {/* Candidate Info */}
                              <div className="space-y-0.5">
                                <h5 className="text-xs font-bold text-white leading-tight">{app.student?.name || 'Unknown'}</h5>
                                <p className="text-[10px] text-slate-500 truncate">{app.student?.email}</p>
                              </div>

                              {/* Skills tags */}
                              {(app.student?.skills || []).length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {(app.student.skills || []).slice(0, 3).map((s, idx) => (
                                    <span key={idx} className="px-1.5 py-0.5 bg-slate-900 rounded text-[9px] font-medium text-slate-400 border border-slate-800">{s}</span>
                                  ))}
                                </div>
                              )}

                              {/* Questionnaire Answers */}
                              {app.answers && app.answers.length > 0 && (
                                <details className="group">
                                  <summary className="text-[10px] text-indigo-400 font-bold cursor-pointer hover:text-indigo-300 list-none flex items-center gap-1">
                                    <ChevronDown className="h-3 w-3 group-open:rotate-180 transition-transform" />
                                    View Answers ({app.answers.length})
                                  </summary>
                                  <div className="mt-2 p-2 bg-slate-900/40 rounded-lg border border-slate-800/60 text-[10px] text-slate-400 space-y-1.5">
                                    {app.answers.map((ans, idx) => (
                                      <div key={idx}>
                                        <span className="font-bold text-slate-300 block">{ans.label}:</span>
                                        {(ans.value || '').startsWith('http') ? (
                                          <a href={ans.value} target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline truncate block">{ans.value}</a>
                                        ) : (
                                          <span className="text-slate-500 leading-relaxed">{ans.value}</span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              )}

                              {/* Interview details pill */}
                              {app.interviewDetails?.date && col.key === 'INTERVIEW_SCHEDULED' && (
                                <div className="p-2 bg-amber-500/5 border border-amber-500/10 rounded-lg text-[9px] font-mono space-y-0.5">
                                  <div className="font-bold text-amber-400">📅 {new Date(app.interviewDetails.date).toLocaleString()}</div>
                                  {app.interviewDetails.location && <div className="text-slate-500">📍 {app.interviewDetails.location}</div>}
                                </div>
                              )}

                              {/* Action buttons */}
                              <div className="pt-1.5 border-t border-slate-800/50 flex items-center justify-between gap-1">
                                {col.key !== 'REJECTED' && col.key !== 'ACCEPTED' && (
                                  <button
                                    onClick={() => handleUpdateApplicantStatus(app._id, 'REJECTED')}
                                    className="p-1.5 bg-red-950/20 hover:bg-red-950 border border-red-900/20 text-red-400 rounded-lg transition-all"
                                    title="Reject"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                <div className="flex gap-1 items-center ml-auto">
                                  {col.key === 'APPLIED' && (
                                    <button
                                      onClick={() => handleUpdateApplicantStatus(app._id, 'SHORTLISTED')}
                                      className="px-2.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 text-indigo-400 hover:text-white rounded-lg text-[9px] font-bold transition-all"
                                    >
                                      Shortlist ✓
                                    </button>
                                  )}
                                  
                                  {col.key === 'SHORTLISTED' && (
                                    <button
                                      onClick={() => setSchedulingApp(app)}
                                      className="px-2.5 py-1.5 bg-amber-600/10 hover:bg-amber-600 border border-amber-500/20 text-amber-400 hover:text-white rounded-lg text-[9px] font-bold transition-all flex items-center gap-1"
                                    >
                                      <CalendarClock className="h-3 w-3" /> Schedule
                                    </button>
                                  )}

                                  {col.key === 'INTERVIEW_SCHEDULED' && (
                                    <button
                                      onClick={() => handleUpdateApplicantStatus(app._id, 'ACCEPTED')}
                                      className="px-2.5 py-1.5 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 text-emerald-400 hover:text-white rounded-lg text-[9px] font-bold transition-all flex items-center gap-1"
                                    >
                                      <Check className="h-3 w-3" /> Accept
                                    </button>
                                  )}
                                </div>
                              </div>

                            </div>
                          ))
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </main>

      {/* PROPOSAL MODAL WITH AI COPROCESSOR */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-2xl shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-purple-500" />
            
            <div className="p-5 border-b border-slate-850 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Deploy Event Proposal Blueprint</h3>
                <p className="text-[10px] text-slate-400">Initialize a proposal and request budget allocation clearance.</p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              
              {/* AI Coprocessor Box */}
              <div className="p-4 bg-indigo-600/5 border border-indigo-500/15 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-400">
                  <Sparkles className="h-4.5 w-4.5 text-indigo-400 animate-pulse" /> Gemini AI Coprocessor Engine
                </div>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Shorthand prompt: Hackathon on Web3 and AI, 24 hours, needs 5k budget..."
                    className="flex-1 bg-slate-950 border border-slate-850 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-650 focus:outline-none"
                  />
                  
                  <select
                    value={aiCategory}
                    onChange={(e) => setAiCategory(e.target.value)}
                    className="bg-slate-950 border border-slate-850 rounded-xl px-2 py-2 text-xs text-slate-450 focus:outline-none cursor-pointer"
                  >
                    <option value="Technical">Technical</option>
                    <option value="Cultural">Cultural</option>
                    <option value="Sports">Sports</option>
                  </select>
                  
                  <button
                    type="button"
                    onClick={handleAIGenerate}
                    disabled={isAiLoading}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-650/50 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/10 flex items-center gap-1 shrink-0"
                  >
                    {isAiLoading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : 'AI Optimize'}
                  </button>
                </div>
              </div>

              {/* PROPOSAL SUBMISSION FORM */}
              <form onSubmit={handleCreateEvent} className="space-y-4">
                {statusMsg.text && (
                  <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    statusMsg.type === 'success' 
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                      : 'bg-red-500/10 border-red-500/20 text-red-400'
                  }`}>
                    {statusMsg.type === 'success' ? <CheckCircle className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    <span className="flex-1">{statusMsg.text}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Event Label Title</label>
                  <input 
                    type="text" 
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. National Web3 and AI Hackathon"
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Description & Timeline (Markdown)</label>
                  <textarea 
                    rows="4"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide detailed description, rules, agenda outline..."
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all font-mono resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Campus Venue Location</label>
                    <input 
                      type="text" 
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="e.g. Seminar Hall"
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Execution Date</label>
                    <input 
                      type="date" 
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white focus:outline-none focus:border-indigo-500 transition-all color-scheme-dark"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Requested Budget (₹)</label>
                    <input 
                      type="number" 
                      value={budgetRequested}
                      onChange={(e) => setBudgetRequested(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Ticket Price (₹)</label>
                    <input 
                      type="number" 
                      value={ticketPrice}
                      onChange={(e) => setTicketPrice(e.target.value)}
                      placeholder="0 for Free"
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Max Seat Capacity</label>
                    <input 
                      type="number" 
                      value={maxCapacity}
                      onChange={(e) => setMaxCapacity(e.target.value)}
                      placeholder="e.g. 100"
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500 transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-650/50 text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl transition-all shadow-lg shadow-indigo-600/25 mt-2 flex items-center justify-center gap-1.5"
                >
                  {actionLoading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : 'Commit Scheme Proposal'}
                </button>
              </form>

            </div>
          </div>
        </div>
      )}

      {/* DYNAMIC VENUE QR CODE DISPLAY MODAL */}
      {displayQrEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl shadow-2xl relative overflow-hidden p-8 text-center space-y-6">
            
            <button 
              onClick={() => setDisplayQrEvent(null)}
              className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white tracking-tight">{displayQrEvent.title}</h3>
              <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest">Venue Check-in Gate QR</p>
            </div>

            <div className="bg-white p-6 rounded-2xl inline-block shadow-inner mx-auto">
              {/* Generates code format: EVENT:eventId */}
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=EVENT:${displayQrEvent._id}&color=020617`} 
                alt="Venue check-in QR"
                className="w-48 h-48"
              />
            </div>

            <div className="p-3.5 bg-slate-950 border border-slate-850 rounded-2xl space-y-1 text-left font-mono">
              <div className="text-[10px] text-slate-500 uppercase font-black tracking-wider">Gate check-in token:</div>
              <div className="text-[9px] text-slate-450 break-all select-all">EVENT:{displayQrEvent._id}</div>
            </div>

            <p className="text-[10px] text-slate-500">Students can scan this QR code with their mobile device camera or paste the check-in token in their dashboard scanner to mark attendance.</p>
          </div>
        </div>
      )}

      {/* INTERVIEW SCHEDULING DETAILS MODAL */}
      {schedulingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
            
            <div className="p-5 border-b border-slate-850 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Schedule Candidate Interview</h3>
                <p className="text-[10px] text-slate-400">Candidate: {schedulingApp.student?.name}</p>
              </div>
              <button 
                onClick={() => setSchedulingApp(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Interview Date & Time</label>
                <input 
                  type="datetime-local"
                  required
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white focus:outline-none focus:border-amber-500 transition-all color-scheme-dark"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Interview Location / Link</label>
                <input 
                  type="text"
                  required
                  value={interviewLocation}
                  onChange={(e) => setInterviewLocation(e.target.value)}
                  placeholder="e.g. Tech Block Rm 302 or Zoom URL"
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-amber-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Evaluation Notes</label>
                <textarea 
                  rows="2"
                  value={interviewNotes}
                  onChange={(e) => setInterviewNotes(e.target.value)}
                  placeholder="e.g. Review their GitHub repository beforehand."
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-amber-500 transition-all resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={actionLoading}
                className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs uppercase tracking-wider py-3 rounded-xl transition-all shadow-lg shadow-amber-500/15 mt-2 flex items-center justify-center gap-1.5"
              >
                {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Interview Appointment'}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default LeaderDashboard;