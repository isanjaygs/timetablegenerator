import React, { useState } from 'react';
import axios from 'axios';
import { 
  Settings, UserPlus, BookOpen, Clock, AlertCircle, 
  Trash2, Plus, CalendarDays, Calendar, UserCheck, User, Download
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function App() {
  const [numDays, setNumDays] = useState(5);
  // Default structure for time slots retains some placeholders so users understand formatting
  const [timeSlots, setTimeSlots] = useState([
    "09:00 - 10:00",
    "10:00 - 11:00",
    "11:15 - 12:15",
    "01:00 - 02:00",
    "02:00 - 03:00",
    "03:15 - 04:15"
  ]);

  // Clean empty defaults for real-world usage
  const [teachers, setTeachers] = useState([
    { teacher_id: "", qualified_subjects: "" }
  ]);

  const [classes, setClasses] = useState([
    {
      class_id: "",
      subjects: [
        { subject_id: "", required_periods: 1, preferred_teacher: "" }
      ]
    }
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [results, setResults] = useState(null);
  const [selectedTeacher, setSelectedTeacher] = useState(null);

  // Time Slot Handlers
  const addTimeSlot = () => setTimeSlots([...timeSlots, ""]);
  const removeTimeSlot = (idx) => setTimeSlots(timeSlots.filter((_, i) => i !== idx));
  const updateTimeSlot = (idx, val) => {
    const newSlots = [...timeSlots];
    newSlots[idx] = val;
    setTimeSlots(newSlots);
  };

  // Teacher Handlers
  const addTeacher = () => setTeachers([...teachers, { teacher_id: "", qualified_subjects: "" }]);
  const removeTeacher = (idx) => setTeachers(teachers.filter((_, i) => i !== idx));
  const updateTeacher = (idx, field, val) => {
    const newT = [...teachers];
    newT[idx][field] = val.toUpperCase();
    setTeachers(newT);
  };

  // Class Handlers
  const addClass = () => setClasses([...classes, { class_id: "", subjects: [{ subject_id: "", required_periods: 1, preferred_teacher: "" }] }]);
  const removeClass = (idx) => setClasses(classes.filter((_, i) => i !== idx));
  const updateClassId = (idx, val) => {
    const newC = [...classes];
    newC[idx].class_id = val.toUpperCase();
    setClasses(newC);
  };

  const addSubject = (classIdx) => {
    const newC = [...classes];
    newC[classIdx].subjects.push({ subject_id: "", required_periods: 1, preferred_teacher: "" });
    setClasses(newC);
  };
  const removeSubject = (classIdx, subIdx) => {
    const newC = [...classes];
    newC[classIdx].subjects.splice(subIdx, 1);
    setClasses(newC);
  };
  const updateSubject = (classIdx, subIdx, field, val) => {
    const newC = [...classes];
    newC[classIdx].subjects[subIdx][field] = field === 'subject_id' ? val.toUpperCase() : val;
    setClasses(newC);
  };

  const getQualifiedTeachersForSubject = (subjectId) => {
      if (!subjectId) return [];
      const normalizedSub = subjectId.trim().toUpperCase();
      return teachers
        .filter(t => t.teacher_id.trim() !== '' && t.qualified_subjects.split(',').map(s=>s.trim().toUpperCase()).includes(normalizedSub))
        .map(t => t.teacher_id.toUpperCase());
  };

  const generateTimetable = async () => {
    setLoading(true);
    setError(null);
    setResults(null);
    setSelectedTeacher(null); // reset selected teacher view when regenerating
    try {
      // Parse comma-separated subjects into arrays, filter out empty teachers
      const parsedTeachers = teachers
        .filter(t => t.teacher_id.trim() !== '')
        .map(t => ({
          teacher_id: t.teacher_id,
          qualified_subjects: t.qualified_subjects.split(',').map(s => s.trim()).filter(s => s)
        }));

      const parsedClasses = classes
        .filter(c => c.class_id.trim() !== '')
        .map(c => ({
          ...c,
          subjects: c.subjects.filter(s => s.subject_id.trim() !== '').map(s => ({
            subject_id: s.subject_id,
            required_periods: parseInt(s.required_periods) || 0,
            preferred_teacher: s.preferred_teacher && s.preferred_teacher.trim() !== "" ? s.preferred_teacher : null
          }))
        }));

      const payload = {
        num_days: numDays,
        time_slots: timeSlots,
        teachers: parsedTeachers,
        classes: parsedClasses
      };
      
      const response = await axios.post("http://127.0.0.1:8000/generate", payload);
      
      if (response.data.status === "infeasible") {
        setError(response.data.message || "Constraints are too conflicting.");
      } else {
        setResults(response.data);
      }
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = (scheduleData, title, type) => {
    const doc = new jsPDF('landscape');
    const days = Array.from({length: numDays}, (_, i) => i + 1);
    
    const formattedTitle = `${title} Timetable`;
    
    // Add title text to PDF
    doc.setFontSize(18);
    doc.text(formattedTitle, 14, 22);
    doc.setFontSize(11);
    doc.text("Generated by AI Timetable Optimizer", 14, 30);
    
    // Setup Column Headers
    const head = [["Time \\ Day", ...days.map(d => `Day ${d}`)]];
    
    // Setup Rows
    const body = [];
    timeSlots.forEach((timeLabel, slotIdx) => {
      const p = slotIdx + 1;
      const row = [timeLabel];
      
      days.forEach(d => {
        const slot = scheduleData.find(s => s.day === d && s.period === p);
        if (slot) {
          if (type === 'class') {
             row.push(`${slot.subject_id}\n[${slot.teacher_id}]`);
          } else {
             row.push(`${slot.class_id}\n[${slot.subject_id}]`);
          }
        } else {
          row.push("-"); 
        }
      });
      body.push(row);
    });

    autoTable(doc, {
      startY: 36,
      head: head,
      body: body,
      theme: 'grid',
      headStyles: { fillColor: [99, 102, 241], textColor: [255, 255, 255] },
      styles: { fontSize: 10, halign: 'center', valign: 'middle' },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'left', fillColor: [245, 245, 250] }
      }
    });

    doc.save(`${title.replace(/\\s+/g, '_')}_Timetable.pdf`);
  };

  const renderClassScheduleGrid = (scheduleData) => {
    const days = Array.from({length: numDays}, (_, i) => i + 1);
    return (
      <div style={{overflowX: 'auto'}}>
        <table className="schedule-table">
          <thead>
            <tr>
              <th>Time \\ Day</th>
              {days.map(d => <th key={d}>Day {d}</th>)}
            </tr>
          </thead>
          <tbody>
            {timeSlots.map((timeLabel, slotIdx) => {
              const p = slotIdx + 1;
              return (
                <tr key={p}>
                  <th style={{whiteSpace: 'nowrap'}}>{timeLabel}</th>
                  {days.map(d => {
                    const slot = scheduleData.find(s => s.day === d && s.period === p);
                    return (
                      <td key={`${d}-${p}`}>
                        {slot ? (
                          <div className="slot-card">
                            <span className="slot-subject">{slot.subject_id}</span>
                            <span className="slot-teacher">[{slot.teacher_id}]</span>
                          </div>
                        ) : (
                          <span style={{color: 'rgba(255,255,255,0.2)'}}>-</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    );
  };
  
  // Derives a single teacher's schedule from the master results object
  const getTeacherSchedule = (teacherId) => {
    let slots = [];
    if (results && results.timetables) {
        results.timetables.forEach(tt => {
            tt.schedule.forEach(s => {
                if (s.teacher_id === teacherId) {
                    slots.push({
                        ...s,
                        class_id: tt.class_id
                    });
                }
            });
        });
    }
    return slots;
  };

  const renderTeacherScheduleGrid = (scheduleData) => {
    const days = Array.from({length: numDays}, (_, i) => i + 1);
    return (
      <div style={{overflowX: 'auto'}}>
        <table className="schedule-table" style={{border: '1px solid var(--accent)'}}>
          <thead>
            <tr>
              <th>Time \\ Day</th>
              {days.map(d => <th key={d}>Day {d}</th>)}
            </tr>
          </thead>
          <tbody>
            {timeSlots.map((timeLabel, slotIdx) => {
              const p = slotIdx + 1;
              return (
                <tr key={p}>
                  <th style={{whiteSpace: 'nowrap'}}>{timeLabel}</th>
                  {days.map(d => {
                    const slot = scheduleData.find(s => s.day === d && s.period === p);
                    return (
                      <td key={`${d}-${p}`}>
                        {slot ? (
                          <div className="slot-card">
                            <span className="slot-subject" style={{color: 'var(--accent)'}}>{slot.class_id}</span>
                            <span className="slot-teacher">{slot.subject_id}</span>
                          </div>
                        ) : (
                          <span style={{color: 'rgba(255,255,255,0.2)'}}>-</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="layout">
      <div className="header">
        <h1>AI Timetable Optimizer</h1>
        <p style={{color: 'var(--text-secondary)'}}>Dynamic Constraint Generation</p>
      </div>

      <div style={{display: 'flex', gap: '2rem', flexWrap: 'wrap'}}>
        
        {/* Left Column: Configuration */}
        <div style={{flex: '1 1 450px', display: 'flex', flexDirection: 'column', gap: '1.5rem'}}>
          
          <div className="glass-panel">
            <h2 style={{display: 'flex', alignItems: 'center', gap: '8px'}}><Settings size={20}/> Global Settings</h2>
            <div style={{marginBottom: '1.5rem'}}>
              <label style={{display: 'block', fontSize: '0.9rem', marginBottom: '4px'}}>Days per Week</label>
              <input type="number" min="1" max="7" value={numDays} onChange={e => setNumDays(parseInt(e.target.value))} style={{width: '100px'}} />
            </div>

            <div>
              <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', marginBottom: '8px'}}><Clock size={16}/> Daily Time Slots</label>
              <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                {timeSlots.map((ts, idx) => (
                  <div key={idx} style={{display: 'flex', gap: '8px'}}>
                    <input style={{flex: 1}} value={ts} onChange={e => updateTimeSlot(idx, e.target.value)} placeholder="e.g. 09:00 - 10:00" />
                    <button className="btn-danger" onClick={() => removeTimeSlot(idx)}><Trash2 size={16}/></button>
                  </div>
                ))}
                <button onClick={addTimeSlot} style={{background: 'rgba(255,255,255,0.05)', color: 'white', alignSelf: 'flex-start'}}><Plus size={14}/> Add Slot</button>
              </div>
            </div>
          </div>

          <div className="glass-panel" style={{border: '1px solid rgba(99, 102, 241, 0.4)', background: 'rgba(99, 102, 241, 0.05)'}}>
            <h2 style={{display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)'}}><UserCheck size={20}/> Teachers Pool</h2>
            <p style={{fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem'}}>
              Define your teachers. The AI will optimally assign them to your classes based on their qualified subjects.
            </p>
            <div style={{display: 'flex', flexDirection: 'column', gap: '1rem'}}>
              {teachers.map((t, idx) => (
                <div key={idx} style={{display: 'flex', gap: '8px', alignItems: 'flex-start'}}>
                  <input style={{flex: 1}} placeholder="Teacher Name" value={t.teacher_id} onChange={e => updateTeacher(idx, 'teacher_id', e.target.value)} />
                  <input style={{flex: 1.5}} placeholder="Subjects (e.g. MATH, PHYSICS)" value={t.qualified_subjects} onChange={e => updateTeacher(idx, 'qualified_subjects', e.target.value)} />
                  <button className="btn-danger" onClick={() => removeTeacher(idx)}><Trash2 size={16}/></button>
                </div>
              ))}
              <button className="btn-primary" onClick={addTeacher} style={{alignSelf: 'flex-start'}}><UserPlus size={16}/> Add Teacher</button>
            </div>
          </div>

          <div className="glass-panel">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem'}}>
              <h2 style={{display: 'flex', alignItems: 'center', gap: '8px', margin: 0}}><BookOpen size={20}/> Classes Needed</h2>
              <button className="btn-primary" onClick={addClass}><Plus size={16}/> Add Class</button>
            </div>

            <div style={{display: 'flex', flexDirection: 'column', gap: '2rem'}}>
              {classes.map((cls, classIdx) => (
                <div key={classIdx} style={{background: 'rgba(0,0,0,0.15)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--glass-border)'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '1rem'}}>
                    <input 
                      value={cls.class_id} 
                      onChange={e => updateClassId(classIdx, e.target.value)} 
                      placeholder="Class Name (e.g. AIML-A)"
                      style={{fontSize: '1.1rem', fontWeight: 'bold', width: '100%'}}
                    />
                    <button className="btn-danger" onClick={() => removeClass(classIdx)}><Trash2 size={16}/></button>
                  </div>

                  <div style={{display: 'flex', flexDirection: 'column', gap: '0.8rem'}}>
                    {cls.subjects.map((sub, subIdx) => {
                      const qualifiedList = getQualifiedTeachersForSubject(sub.subject_id);
                      return (
                      <div key={subIdx} style={{display: 'flex', flexDirection: 'column', gap: '0.5rem', background: 'rgba(0,0,0,0.1)', padding: '0.5rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.02)'}}>
                        <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
                          <input style={{flex: 2}} placeholder="Subject Needed" value={sub.subject_id} onChange={e => updateSubject(classIdx, subIdx, 'subject_id', e.target.value)} />
                          
                          <div style={{flex: 1, display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <input style={{width: '100%', minWidth: '60px'}} type="number" min="1" value={sub.required_periods} onChange={e => updateSubject(classIdx, subIdx, 'required_periods', e.target.value)} />
                            <span style={{fontSize: '0.85rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap'}}>hrs / week</span>
                          </div>

                          <button className="btn-danger" style={{padding: '0.5rem'}} onClick={() => removeSubject(classIdx, subIdx)}><Trash2 size={14}/></button>
                        </div>
                        
                        <select 
                          style={{width: '100%', background: 'rgba(255,255,255,0.05)', fontSize: '0.9rem'}} 
                          value={sub.preferred_teacher || ""} 
                          onChange={e => updateSubject(classIdx, subIdx, 'preferred_teacher', e.target.value)}
                        >
                          <option value="">Teacher Preference (if any)</option>
                          {qualifiedList.map(t_id => <option key={t_id} value={t_id}>{t_id}</option>)}
                        </select>
                      </div>
                    )})}
                    <button onClick={() => addSubject(classIdx)} style={{marginTop: '0.5rem', background: 'rgba(255,255,255,0.05)', color: 'white', alignSelf: 'flex-start'}}><Plus size={14}/> Add Subject Requirement</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button className="btn-primary" style={{width: '100%', justifyContent: 'center', padding: '1rem', fontSize: '1.1rem', background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', border: 'none', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.4)'}} onClick={generateTimetable} disabled={loading}>
            {loading ? 'AI Solving Schedule...' : 'Generate Intelligent Timetable'}
            {loading ? null : <CalendarDays size={18} />}
          </button>
          
          {error && <div style={{background: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', display: 'flex', gap: '8px'}}><AlertCircle style={{flexShrink: 0}}/> <span>{error}</span></div>}

        </div>

        {/* Right Column: Visualization */}
        <div style={{flex: '1 1 600px'}}>
          {results ? (
            <div style={{display: 'flex', flexDirection: 'column', gap: '2rem', animation: 'fadeIn 0.5s ease'}}>
              <div className="glass-panel" style={{border: '1px solid rgba(16, 185, 129, 0.3)'}}>
                <h3 style={{margin: 0, color: 'var(--success)'}}>✓ AI Found Valid Schedule in {results.generation_time_seconds}s</h3>
              </div>
              
              {results.timetables.map((tt, i) => (
                <div key={i} className="glass-panel">
                  <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem'}}>
                    <h2 style={{color: 'var(--text-primary)', margin: 0}}>{tt.class_id} Timetable</h2>
                    <button className="btn-primary" style={{padding: '0.5rem 1rem', fontSize: '0.85rem', background: 'rgba(255,255,255,0.1)'}} onClick={() => downloadPDF(tt.schedule, tt.class_id, 'class')}>
                      <Download size={14}/> Download PDF
                    </button>
                  </div>
                  {renderClassScheduleGrid(tt.schedule)}
                </div>
              ))}

              {/* Teacher Schedules Feature */}
              <div className="glass-panel" style={{marginTop: '1rem', background: 'rgba(0,0,0,0.2)'}}>
                <h2 style={{color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.25rem'}}><UserCheck size={20}/> Teacher Personal Schedules</h2>
                <div style={{display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '1.5rem'}}>
                  {teachers.filter(t => t.teacher_id.trim() !== '').map(t => {
                     const isSelected = selectedTeacher === t.teacher_id;
                     return (
                        <button key={t.teacher_id} onClick={() => setSelectedTeacher(t.teacher_id)} style={{
                            background: isSelected ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                            color: 'white',
                            border: isSelected ? '1px solid var(--accent-hover)' : '1px solid var(--glass-border)'
                        }}>
                          <User size={14}/> {t.teacher_id}
                        </button>
                     )
                  })}
                </div>
                
                {selectedTeacher && (
                   <div style={{animation: 'fadeIn 0.3s ease'}}>
                     <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem'}}>
                       <h3 style={{color: 'var(--accent)', margin: 0, fontSize: '1.1rem'}}>{selectedTeacher}'s Master Schedule</h3>
                       <button className="btn-primary" style={{padding: '0.5rem 1rem', fontSize: '0.85rem', background: 'rgba(255,255,255,0.1)'}} onClick={() => downloadPDF(getTeacherSchedule(selectedTeacher), selectedTeacher, 'teacher')}>
                         <Download size={14}/> Download PDF
                       </button>
                     </div>
                     {renderTeacherScheduleGrid(getTeacherSchedule(selectedTeacher))}
                   </div>
                )}
              </div>

              {/* Utilization Summary Feature */}
              {results.teacher_utilization && (
                <div className="glass-panel" style={{marginTop: '1rem', border: '1px solid rgba(255,255,255,0.1)'}}>
                  <h2 style={{color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.25rem'}}><AlertCircle size={20}/> Utilization Summary</h2>
                  <ul style={{listStyle: 'none', padding: 0, margin: 0}}>
                    {results.teacher_utilization.map((u, i) => (
                       <li key={i} style={{display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: 'rgba(0,0,0,0.2)', marginBottom: '0.5rem', borderRadius: '8px'}}>
                         <strong style={{minWidth: '150px'}}>{u.teacher_id}</strong>
                         {u.unused 
                            ? <span style={{color: 'var(--text-secondary)'}}> Unused (0 total hours assigned)</span> 
                            : <span style={{color: 'var(--success)'}}> {u.assigned_periods} total hours assigned</span>}
                       </li>
                    ))}
                  </ul>
                  <p style={{fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '1rem', marginBottom: 0}}>
                     The AI optimized assignments based on maximum efficiency. If a teacher was unused, the timetable could be entirely fulfilled without them!
                  </p>
                </div>
              )}

            </div>
          ) : (
            <div className="glass-panel" style={{height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '400px', color: 'var(--text-secondary)', textAlign: 'center'}}>
              <Calendar size={64} style={{marginBottom: '1rem', opacity: 0.5}}/>
              <p>Setup the Global settings, Teachers pool, and Class requirements.<br/>The AI will figure out who teaches what, when!</p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
