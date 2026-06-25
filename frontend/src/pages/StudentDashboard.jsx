// frontend/src/pages/StudentDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import api from '../api';
import { 
  Calendar, MapPin, LogOut, CheckCircle2, 
  Sparkles, Loader2, Ticket, QrCode, X, Award, Download,
  Layers, Users, HelpCircle, Compass, FileText, Camera, Send
} from 'lucide-react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import socket from '../socket';

const StudentDashboard = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  
  const [activeTab, setActiveTab] = useState('events'); // 'events', 'tickets', 'recruitment', 'scanner'
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  
  // Modals / Detail views
  const [activeQrData, setActiveQrData] = useState(null);
  const [activeCertificate, setActiveCertificate] = useState(null);
  const [applyingClub, setApplyingClub] = useState(null);
  
  // Form submission state
  const [answers, setAnswers] = useState({});
  const [manualCode, setManualCode] = useState('');
  const [scanMessage, setScanMessage] = useState({ type: '', text: '' });

  const currentStudentName = user?.name || 'Student';

  // Fetch data depending on activeTab
  const fetchData = async () => {
    try {
      setIsLoading(true);
      if (activeTab === 'events' || activeTab === 'tickets') {
        const response = await api.get('/events/live');
        if (response.data && response.data.data) {
          setEvents(response.data.data.events || []);
        }
      } else if (activeTab === 'recruitment') {
        const [drivesRes, appsRes] = await Promise.all([
          api.get('/clubs/open-drives'), // Only clubs actively recruiting
          api.get('/recruitment/my-applications')
        ]);
        if (drivesRes.data && drivesRes.data.data) {
          setClubs(drivesRes.data.data.clubs || []);
        }
        if (appsRes.data && appsRes.data.data) {
          setMyApplications(appsRes.data.data.applications || []);
        }
      }
    } catch (err) {
      console.error('Failed to sync student data matrix:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  // Real-time Socket.IO Sync listeners
  useEffect(() => {
    socket.connect();

    socket.on('ticket_purchased', ({ eventId, remaining }) => {
      setEvents(prevEvents => prevEvents.map(e => {
        if (e._id === eventId) {
          // Adjust attendees list to mimic ticket reservation change locally
          const updatedAttendees = [...(e.attendees || [])];
          // If we don't have the user's name but count changes, we adjust ticketsSold
          return { 
            ...e, 
            ticketsSold: e.maxCapacity - remaining,
            // Adjust the attendees count by generating placeholder items to match the count if needed
            attendees: updatedAttendees.length > (e.maxCapacity - remaining) 
              ? updatedAttendees 
              : Array(e.maxCapacity - remaining).fill('')
          };
        }
        return e;
      }));
    });

    socket.on('event_reviewed', ({ event }) => {
      if (event.status === 'LIVE') {
        setEvents(prevEvents => {
          const exists = prevEvents.some(e => e._id === event._id);
          if (exists) {
            return prevEvents.map(e => e._id === event._id ? event : e);
          }
          return [...prevEvents, event];
        });
      } else {
        setEvents(prevEvents => prevEvents.filter(e => e._id !== event._id));
      }
    });

    socket.on('application_status_updated', ({ studentId, applicationId, status }) => {
      if (user && studentId === user._id) {
        setMyApplications(prevApps => prevApps.map(a => {
          if (a._id === applicationId) {
            return { ...a, status };
          }
          return a;
        }));
      }
    });

    return () => {
      socket.off('ticket_purchased');
      socket.off('event_reviewed');
      socket.off('application_status_updated');
      socket.disconnect();
    };
  }, [user]);

  // QR Code Scanner Effect
  useEffect(() => {
    let scanner = null;
    if (activeTab === 'scanner') {
      setScanMessage({ type: '', text: '' });
      
      // Delay initialization slightly to ensure element is rendered
      const timer = setTimeout(() => {
        try {
          scanner = new Html5QrcodeScanner('qr-reader', {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            rememberLastUsedCamera: true
          }, false);

          scanner.render(
            async (decodedText) => {
              await handleAttendanceScan(decodedText);
              if (scanner) {
                scanner.clear().catch(e => console.warn('Failed to clear scanner:', e));
              }
            },
            (error) => {
              // Ignore standard scanning errors (no QR code in frame)
            }
          );
        } catch (err) {
          console.error('QR scanner rendering error:', err);
        }
      }, 300);

      return () => {
        clearTimeout(timer);
        if (scanner) {
          scanner.clear().catch(e => console.warn('Failed to clear scanner on unmount:', e));
        }
      };
    }
  }, [activeTab]);

  // Razorpay Checkout Integration
  const handleRegisterEvent = async (event) => {
    setActionLoadingId(event._id);
    try {
      if (event.ticketPrice === 0) {
        // Free Event: Register Directly
        const response = await api.post(`/events/register/${event._id}`);
        alert(response.data?.message || '🎟️ Access Pass successfully registered for free!');
        fetchData();
        return;
      }

      // Paid Event: Call Razorpay API Pipeline
      const response = await api.post('/payments/checkout', { eventId: event._id });
      const { order, keyId } = response.data.data;

      // Check if it is a mock order
      const isMock = order.id && order.id.startsWith('order_mock_');

      if (isMock) {
        // Demonstration fallback: ask user to simulate success
        const confirmMock = window.confirm(
          `Demo Mode Detected!\n\nThis event costs ₹${event.ticketPrice}.\nWould you like to simulate a successful Razorpay payment?`
        );
        if (!confirmMock) {
          setActionLoadingId(null);
          return;
        }

        // Call our direct verify endpoint with mock signature arguments
        const verifyRes = await api.post('/payments/verify', {
          razorpay_order_id: order.id,
          razorpay_payment_id: `pay_mock_${Math.random().toString(36).substring(2, 10)}`,
          razorpay_signature: 'mock_signature_verification_hash'
        });
        alert(verifyRes.data?.message || '🎉 Ticket secured successfully! Check-in pass updated.');
        fetchData();
        return;
      }

      const options = {
        key: keyId || 'rzp_test_T3buIK5ksiIGhp',
        amount: order.amount,
        currency: order.currency,
        name: 'ClubOS AI',
        description: `Ticket for ${event.title}`,
        order_id: order.id,
        handler: async (response) => {
          try {
            setActionLoadingId(event._id);
            const verifyRes = await api.post('/payments/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            });
            alert(verifyRes.data?.message || '🎉 Ticket secured successfully! Check-in pass updated.');
            fetchData();
          } catch (verifyErr) {
            alert(verifyErr.response?.data?.message || 'Payment verification failed.');
          } finally {
            setActionLoadingId(null);
          }
        },
        prefill: {
          name: user.name,
          email: user.email
        },
        theme: {
          color: '#6366f1'
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error('Registration/Checkout error:', err);
      alert(err.response?.data?.message || 'Failed to complete registration process.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Claim Attendance Certificate
  const handleClaimCertificate = async (eventId) => {
    setActionLoadingId(eventId);
    try {
      const response = await api.get(`/events/${eventId}/claim-certificate`);
      if (response.data && response.data.data) {
        setActiveCertificate(response.data.data);
      }
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Certificates can only be claimed on the scheduled event day.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Submit Club Application Questionnaire
  const handleApplyClubSubmit = async (e) => {
    e.preventDefault();
    if (!applyingClub) return;

    setActionLoadingId(applyingClub._id);
    try {
      // Format answers into [{ label, value }]
      const formattedAnswers = applyingClub.recruitmentFormFields.map(field => ({
        label: field.label,
        value: answers[field.label] || ''
      }));

      await api.post('/recruitment/apply', {
        clubId: applyingClub._id,
        answers: formattedAnswers
      });

      alert(`🚀 Application submitted successfully to ${applyingClub.name}!`);
      setApplyingClub(null);
      setAnswers({});
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit application.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // QR Scanning and Attendance verification
  const handleAttendanceScan = async (code) => {
    let eventId = code.trim();
    if (code.includes('EVENT:')) {
      // Format: EVENT:eventId|STUDENT:studentName
      const parts = code.split('|')[0];
      eventId = parts.replace('EVENT:', '');
    }

    try {
      setScanMessage({ type: 'loading', text: 'Verifying check-in token...' });
      const response = await api.post(`/events/${eventId}/attend`);
      setScanMessage({ 
        type: 'success', 
        text: response.data?.message || '✅ Check-in complete. Certificate enqueued for background delivery.' 
      });
      fetchData();
    } catch (err) {
      setScanMessage({ 
        type: 'error', 
        text: err.response?.data?.message || 'Check-in failed. Please verify registration status.' 
      });
    }
  };

  // Handle manual code check-in fallback
  const handleManualCodeSubmit = async (e) => {
    e.preventDefault();
    if (!manualCode) return;
    await handleAttendanceScan(manualCode);
    setManualCode('');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans flex flex-col md:flex-row">
      {/* 1. Left Sidebar Navigation Panel */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-900 bg-slate-950/40 backdrop-blur-md flex flex-col shrink-0">
        <div className="p-6 border-b border-slate-900 flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-xl shadow-lg shadow-indigo-600/15">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight uppercase">ClubOS Terminal</h1>
            <p className="text-[10px] text-slate-500 font-mono">Student Access Node</p>
          </div>
        </div>

        {/* User Card */}
        <div className="p-6 border-b border-slate-900">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center font-bold text-indigo-400">
              {currentStudentName.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs font-bold text-white truncate">{currentStudentName}</h4>
              <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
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
            <Compass className="h-4 w-4" /> Explore Events
          </button>
          <button
            onClick={() => setActiveTab('tickets')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'tickets' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <Ticket className="h-4 w-4" /> My Registrations
          </button>
          <button
            onClick={() => setActiveTab('recruitment')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'recruitment' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <Layers className="h-4 w-4" /> Club Recruitment
          </button>
          <button
            onClick={() => setActiveTab('scanner')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'scanner' 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
            }`}
          >
            <Camera className="h-4 w-4" /> Scan Attendance
          </button>
        </nav>

        {/* Portal Switch Option (Only for Club Leaders) */}
        {user?.role === 'club_leader' && (
          <div className="p-4 border-t border-slate-900/60 pb-0">
            <button 
              type="button"
              onClick={() => navigate('/leader-dashboard')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-600/10 border border-indigo-500/20 hover:bg-indigo-500 hover:text-white text-indigo-400 text-xs font-bold transition-all shadow-inner"
            >
              <Layers className="h-4 w-4" /> Go to Leader Portal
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
        
        {/* Welcome Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-br from-slate-900/40 to-slate-900/10 border border-slate-900 p-6 rounded-3xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 rounded-full blur-3xl -z-10 animate-pulseGlow" />
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Welcome back, {currentStudentName.split(' ')[0]}! 👋
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-xl">
              Register for premium events, track recruiting drives, scan gate check-in codes, and retrieve completion certificates.
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl px-5 py-3 text-center shrink-0">
            <span className="text-xs text-slate-500 uppercase tracking-widest font-black block">Access Key</span>
            <span className="text-xs font-mono font-bold text-indigo-400">STUDENT-ACTIVE</span>
          </div>
        </div>

        {/* TAB CONTENTS */}
        
        {/* TAB: EXPLORE EVENTS */}
        {activeTab === 'events' && (
          <div className="space-y-6 animate-fadeIn">
            <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
              <Compass className="h-5 w-5 text-indigo-400" /> Active Campus Events Pipeline
            </h3>

            {isLoading ? (
              <div className="py-20 flex flex-col justify-center items-center gap-3 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
                <p className="text-xs font-mono">Syncing active event ledgers...</p>
              </div>
            ) : events.filter(e => e.status === 'LIVE').length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-3xl py-16 text-center text-slate-500 text-xs">
                No active events listed at this time. Check back later.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {events.filter(e => e.status === 'LIVE').map((event) => {
                  const isRegistered = event.attendees && event.attendees.includes(currentStudentName);
                  const price = event.ticketPrice > 0 ? `₹${event.ticketPrice}` : 'Free Entry';
                  const capacityLoad = event.attendees ? event.attendees.length : 0;
                  const remaining = event.maxCapacity - capacityLoad;

                  return (
                    <div 
                      key={event._id}
                      className="glass-card rounded-2xl p-5 flex flex-col justify-between"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-indigo-400 bg-indigo-500/5 px-2.5 py-1 rounded-lg border border-indigo-500/10 uppercase tracking-wider text-[10px]">
                            {event.club?.name || 'Club'}
                          </span>
                          <span className={event.ticketPrice > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                            {price}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-base font-extrabold text-white tracking-tight leading-snug">
                            {event.title}
                          </h4>
                          <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                            {event.description}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-4 pt-4 mt-4 border-t border-slate-900/50">
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-400">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <span className="truncate">{event.venue}</span>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Calendar className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <span className="truncate">{new Date(event.date).toLocaleDateString()}</span>
                          </div>
                          <div className="col-span-2 text-[10px] font-mono text-slate-500 mt-1">
                            Tickets: {remaining > 0 ? `${remaining} remaining` : 'SOLD OUT'}
                          </div>
                        </div>

                        {isRegistered ? (
                          <div className="w-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2">
                            <CheckCircle2 className="h-4 w-4" /> Registered & Confirmed
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRegisterEvent(event)}
                            disabled={actionLoadingId !== null || remaining <= 0}
                            className="w-full py-2.5 bg-slate-950 hover:bg-indigo-600 border border-slate-800 hover:border-indigo-500 text-slate-300 hover:text-white disabled:bg-slate-900 disabled:text-slate-600 disabled:border-slate-900 rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2"
                          >
                            {actionLoadingId === event._id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : remaining <= 0 ? (
                              'Sold Out'
                            ) : (
                              'Reserve Access Pass'
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: MY REGISTRATIONS & CERTIFICATES */}
        {activeTab === 'tickets' && (
          <div className="space-y-6 animate-fadeIn">
            <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
              <Ticket className="h-5 w-5 text-indigo-400" /> Reserved Access Passes
            </h3>

            {isLoading ? (
              <div className="py-20 flex flex-col justify-center items-center gap-3 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
                <p className="text-xs font-mono">Syncing registrations...</p>
              </div>
            ) : events.filter(e => e.attendees && e.attendees.includes(currentStudentName)).length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-3xl py-16 text-center text-slate-500 text-xs">
                You have not registered for any active events.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {events.filter(e => e.attendees && e.attendees.includes(currentStudentName)).map((event) => {
                  const qrPayload = encodeURIComponent(`EVENT:${event._id}|STUDENT:${currentStudentName}`);
                  const hasAttended = event.attendedStudents && event.attendedStudents.includes(currentStudentName);

                  return (
                    <div 
                      key={event._id}
                      className="glass-card rounded-2xl p-5 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-indigo-400 bg-indigo-500/5 px-2.5 py-1 rounded-lg border border-indigo-500/10 font-bold uppercase tracking-wider text-[10px]">
                            {event.club?.name || 'Club'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            hasAttended 
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                          }`}>
                            {hasAttended ? 'Attended' : 'Registered'}
                          </span>
                        </div>
                        <h4 className="text-base font-extrabold text-white leading-tight">{event.title}</h4>
                        <div className="flex flex-col gap-1 text-[11px] text-slate-400 font-mono">
                          <div className="flex items-center gap-1.5"><MapPin className="h-3 w-3 text-slate-600" /> {event.venue}</div>
                          <div className="flex items-center gap-1.5"><Calendar className="h-3 w-3 text-slate-600" /> {new Date(event.date).toLocaleDateString()}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-5 mt-5 border-t border-slate-900/50">
                        {/* Access QR button */}
                        <button
                          onClick={() => setActiveQrData({ title: event.title, payload: qrPayload })}
                          className="flex-1 py-2 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs font-bold text-indigo-400 hover:text-indigo-300 rounded-xl transition-all flex items-center justify-center gap-1.5"
                        >
                          <QrCode className="h-4 w-4" /> View Ticket
                        </button>
                        
                        {/* Certificate button */}
                        {hasAttended && (
                          <button
                            onClick={() => handleClaimCertificate(event._id)}
                            disabled={actionLoadingId === event._id}
                            className="px-3 py-2 bg-slate-950 hover:bg-amber-600/10 border border-slate-800 hover:border-amber-500 text-amber-400 hover:text-amber-300 rounded-xl transition-all flex items-center justify-center"
                            title="Claim Attendance Certificate"
                          >
                            {actionLoadingId === event._id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Award className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: CLUB RECRUITMENT */}
        {activeTab === 'recruitment' && (
          <div className="space-y-8 animate-fadeIn">
            {/* Subsection: Application Status tracking */}
            <div className="space-y-4">
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-400" /> Recruitment Applications Tracker
              </h3>
              
              {myApplications.length === 0 ? (
                <div className="border border-dashed border-slate-900 rounded-2xl py-8 text-center text-slate-600 text-xs">
                  No applications filed in the current cycle.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myApplications.map((app) => {
                    const statusClass = {
                      APPLIED: 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
                      SHORTLISTED: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
                      INTERVIEW_SCHEDULED: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
                      ACCEPTED: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
                      REJECTED: 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }[app.status] || 'bg-slate-500/10 text-slate-400 border border-slate-500/20';

                    return (
                      <div key={app._id} className="bg-slate-900/20 border border-slate-900 rounded-2xl p-4 flex flex-col justify-between gap-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-white">{app.club?.name || 'Club'}</h4>
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${statusClass}`}>
                            {app.status.replace('_', ' ')}
                          </span>
                        </div>
                        
                        {app.interviewDetails?.date && (
                          <div className="p-3 bg-slate-950 rounded-xl border border-slate-900 text-[11px] text-slate-400 space-y-1">
                            <div className="font-bold text-slate-200">Interview Scheduled:</div>
                            <div>Date: {new Date(app.interviewDetails.date).toLocaleString()}</div>
                            {app.interviewDetails.location && <div>Location: {app.interviewDetails.location}</div>}
                            {app.interviewDetails.notes && <div>Notes: {app.interviewDetails.notes}</div>}
                          </div>
                        )}
                        <span className="text-[10px] text-slate-500">Submitted: {new Date(app.createdAt).toLocaleDateString()}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Subsection: Open Recruitment Drives */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                  <Users className="h-5 w-5 text-emerald-400" /> Open Recruitment Drives
                </h3>
                <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  {clubs.length} Active {clubs.length === 1 ? 'Drive' : 'Drives'}
                </span>
              </div>

              {isLoading ? (
                <div className="py-12 flex flex-col justify-center items-center gap-3 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
                  <p className="text-xs font-mono">Fetching open drives...</p>
                </div>
              ) : clubs.length === 0 ? (
                <div className="border border-dashed border-slate-800 rounded-3xl py-16 text-center space-y-3">
                  <Users className="h-10 w-10 text-slate-700 mx-auto" />
                  <p className="text-slate-500 text-sm font-bold">No Drives Open Right Now</p>
                  <p className="text-slate-600 text-xs max-w-xs mx-auto">Club leaders haven't opened their recruitment drives yet. Check back soon!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {clubs.map((club) => {
                    const hasApplied = myApplications.some(app =>
                      app.club?._id === club._id || app.club === club._id
                    );

                    return (
                      <div key={club._id} className="glass-card rounded-2xl p-5 flex flex-col justify-between border border-emerald-500/10 hover:border-emerald-500/20 transition-all">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-900 px-2 py-0.5 rounded-lg">{club.category}</span>
                            <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-400 uppercase tracking-wider">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Recruiting
                            </span>
                          </div>
                          <h4 className="text-base font-extrabold text-white">{club.name}</h4>
                          <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">{club.description}</p>
                          {club.leader?.name && (
                            <p className="text-[10px] text-slate-500 font-mono">Lead by {club.leader.name}</p>
                          )}
                        </div>

                        <div className="pt-4 mt-4 border-t border-slate-900/50">
                          {hasApplied ? (
                            <div className="w-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-center py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Application Submitted
                            </div>
                          ) : (
                            <button
                              onClick={() => setApplyingClub(club)}
                              disabled={actionLoadingId !== null}
                              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/10"
                            >
                              Apply Now
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: SCAN ATTENDANCE QR */}
        {activeTab === 'scanner' && (
          <div className="space-y-6 max-w-md mx-auto text-center animate-fadeIn py-4">
            <div className="space-y-2">
              <h3 className="text-xl font-extrabold tracking-tight flex items-center justify-center gap-2">
                <Camera className="h-5 w-5 text-indigo-400" /> Smart Attendance Check-In
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Scan the dynamic QR code displayed on the screen at the event venue to mark your attendance and compile your certificate.
              </p>
            </div>

            {/* Scanning window element */}
            <div className="bg-slate-900/30 border border-slate-900 rounded-3xl p-6 space-y-4">
              <div id="qr-reader" className="w-full max-w-sm mx-auto overflow-hidden rounded-2xl border border-slate-850 bg-slate-950 shadow-inner" />
              
              {scanMessage.text && (
                <div className={`p-4 rounded-xl border text-xs text-left ${
                  scanMessage.type === 'loading' ? 'bg-indigo-500/5 border-indigo-500/10 text-indigo-400' :
                  scanMessage.type === 'success' ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-400' :
                  'bg-red-500/5 border-red-500/10 text-red-400'
                } flex items-center gap-2 animate-fadeIn`}>
                  {scanMessage.type === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span className="font-semibold">{scanMessage.text}</span>
                </div>
              )}
            </div>

            {/* Fallback code manual entry (Crucial for Placement demonstration logs) */}
            <div className="border-t border-slate-900 pt-6 space-y-3">
              <div className="flex items-center gap-2 justify-center text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                <HelpCircle className="h-3.5 w-3.5" /> Presentation Fallback Interface
              </div>
              <form onSubmit={handleManualCodeSubmit} className="flex gap-2 max-w-xs mx-auto">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Paste check-in token (e.g. EVENT:id)"
                  className="flex-1 bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-650 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="p-2.5 bg-indigo-650 hover:bg-indigo-500 text-white rounded-xl transition-all"
                  title="Simulate scan check-in"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
              <p className="text-[10px] text-slate-600">Simulates camera check-in on localhost environment models.</p>
            </div>
          </div>
        )}

      </main>

      {/* DYNAMIC QR ACCESS MODAL */}
      {activeQrData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-xs rounded-2xl shadow-2xl relative overflow-hidden p-6 text-center space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider truncate max-w-[80%]">
                {activeQrData.title}
              </span>
              <button 
                onClick={() => setActiveQrData(null)}
                className="text-slate-500 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-white p-4 rounded-xl inline-block mx-auto">
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${activeQrData.payload}&color=020617`} 
                alt="Ticket access QR"
                className="w-40 h-40"
              />
            </div>

            <div className="space-y-1">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">Scan Entry Pass</h5>
              <p className="text-[9px] text-slate-500 font-mono break-all leading-normal">{decodeURIComponent(activeQrData.payload)}</p>
            </div>
          </div>
        </div>
      )}

      {/* DYNAMIC CERTIFICATE AWARD MODAL */}
      {activeCertificate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border-2 border-amber-500/20 w-full max-w-2xl rounded-3xl shadow-2xl relative overflow-hidden p-8 space-y-6 text-center">
            
            <button 
              onClick={() => setActiveCertificate(null)}
              className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-4 border-double border-amber-500/20 p-8 rounded-2xl bg-gradient-to-b from-slate-950 to-slate-900 space-y-6 relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 bg-slate-900 text-amber-400 text-[10px] font-mono tracking-widest font-black uppercase">
                Official verified certificate
              </div>

              <div className="flex justify-center">
                <Award className="h-16 w-16 text-amber-400 animate-pulse" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold tracking-wide text-amber-400 uppercase">Certificate of Attendance</h2>
                <p className="text-xs text-slate-400 italic">This confirms registration and attendance parameters</p>
              </div>

              <div className="space-y-1 pt-4">
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Awarded To</p>
                <h3 className="text-2xl font-black text-white tracking-tight">{activeCertificate.recipient}</h3>
              </div>

              <div className="space-y-1 max-w-md mx-auto pt-2">
                <p className="text-xs text-slate-350 leading-relaxed">
                  For actively participating in <span className="text-indigo-400 font-bold">"{activeCertificate.eventTitle}"</span>, hosted by the campus organizational unit <span className="text-indigo-400 font-semibold">{activeCertificate.organizingClub}</span>.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-8 border-t border-slate-900 text-left text-[10px] font-mono text-slate-500">
                <div>
                  <span className="text-[9px] text-slate-600 block uppercase font-bold">Date of Issue</span>
                  {activeCertificate.issueDate}
                </div>
                <div className="text-right">
                  <span className="text-[9px] text-slate-600 block uppercase font-bold">Verification UID</span>
                  <span className="text-amber-500/80 font-bold">{activeCertificate.certificateUid}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-center">
              <button 
                onClick={() => window.print()}
                className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-bold shadow-lg transition-all transform hover:-translate-y-0.5"
              >
                <Download className="h-4 w-4" /> Export & Print Document
              </button>
            </div>

          </div>
        </div>
      )}

      {/* DYNAMIC QUESTIONNAIRE APPLY MODAL */}
      {applyingClub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-600" />
            
            <div className="p-5 border-b border-slate-850 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Apply to {applyingClub.name}</h3>
                <p className="text-[10px] text-slate-400">Complete recruitment registration parameters</p>
              </div>
              <button 
                onClick={() => { setApplyingClub(null); setAnswers({}); }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleApplyClubSubmit} className="p-5 space-y-4">
              {applyingClub.recruitmentFormFields.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 italic text-center">No questionnaire fields configured by the Club Leader. Press submit to apply directly.</p>
              ) : (
                applyingClub.recruitmentFormFields.map((field, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-400">
                      {field.label} {field.required && <span className="text-red-400">*</span>}
                    </label>
                    
                    {field.fieldType === 'textarea' ? (
                      <textarea
                        rows="3"
                        required={field.required}
                        value={answers[field.label] || ''}
                        onChange={(e) => setAnswers(prev => ({ ...prev, [field.label]: e.target.value }))}
                        placeholder={`Provide detailed details...`}
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all resize-none"
                      />
                    ) : (
                      <input
                        type={field.fieldType === 'url' ? 'url' : 'text'}
                        required={field.required}
                        value={answers[field.label] || ''}
                        onChange={(e) => setAnswers(prev => ({ ...prev, [field.label]: e.target.value }))}
                        placeholder={field.fieldType === 'url' ? 'https://github.com/...' : 'Your answer...'}
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2.5 px-4 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
                      />
                    )}
                  </div>
                ))
              )}

              <button
                type="submit"
                disabled={actionLoadingId !== null}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider py-3 rounded-xl transition-all shadow-lg shadow-indigo-600/25 mt-2 flex items-center justify-center gap-1.5"
              >
                {actionLoadingId === applyingClub._id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>Submit Application</>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default StudentDashboard;