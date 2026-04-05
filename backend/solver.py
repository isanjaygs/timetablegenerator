from ortools.sat.python import cp_model
from typing import Dict, Any
import time
import math

def generate_timetable(request_data: Dict[str, Any]) -> Dict[str, Any]:
    start_time = time.time()
    
    num_days = request_data["num_days"]
    time_slots = request_data["time_slots"]
    periods_per_day = len(time_slots)
    classes = request_data["classes"]
    teachers = request_data["teachers"]
    
    total_slots_per_week = num_days * periods_per_day
    
    # ---------------------------------------------------------
    # PRE-FLIGHT CHECKS: Detect insufficient teachers early
    # ---------------------------------------------------------
    subject_requirements = {}
    for c in classes:
        for sub in c["subjects"]:
            s_id = sub["subject_id"]
            subject_requirements[s_id] = subject_requirements.get(s_id, 0) + sub["required_periods"]
            
    teacher_qualifications = {t["teacher_id"]: set(t["qualified_subjects"]) for t in teachers}
    teacher_ids = [t["teacher_id"] for t in teachers]
    class_ids = [c["class_id"] for c in classes]
    
    for s_id, req_p in subject_requirements.items():
        qualified_t = [t_id for t_id, q in teacher_qualifications.items() if s_id in q]
        
        if not qualified_t:
             return {
                 "status": "infeasible",
                 "message": f"Insufficient teachers! No teacher is qualified to teach '{s_id}'. You need at least 1 qualified teacher.",
                 "timetables": None,
                 "generation_time_seconds": round(time.time() - start_time, 2)
             }
             
        # Theoretical minimum number of teachers needed to cover the sheer volume of periods
        min_teachers_needed = math.ceil(req_p / total_slots_per_week)
        
        if len(qualified_t) < min_teachers_needed:
            return {
                "status": "infeasible",
                "message": f"Insufficient teachers for '{s_id}'! Total requested periods is {req_p}, but a single teacher can only work a maximum of {total_slots_per_week} periods per week. You need at least {min_teachers_needed} teacher(s), but only have {len(qualified_t)} qualified.",
                "timetables": None,
                "generation_time_seconds": round(time.time() - start_time, 2)
            }
            
    # ---------------------------------------------------------
    # CONSTRAINT PROGRAMMING SOLVER
    # ---------------------------------------------------------
    model = cp_model.CpModel()
    Z = {}
    Y = {}
    
    for c in classes:
        c_id = c["class_id"]
        for sub in c["subjects"]:
            s_id = sub["subject_id"]
            req_p = sub["required_periods"]
            pref_t = sub.get("preferred_teacher")
            
            qualified_teachers = [t_id for t_id, subjects in teacher_qualifications.items() if s_id in subjects]
                
            # Create variables ONLY for qualified teachers
            for t_id in qualified_teachers:
                Y[(c_id, s_id, t_id)] = model.NewBoolVar(f"Y_{c_id}_{s_id}_{t_id}")
                for d in range(num_days):
                    for p in range(periods_per_day):
                        Z[(c_id, s_id, t_id, d, p)] = model.NewBoolVar(f"Z_{c_id}_{s_id}_{t_id}_{d}_{p}")
                        
            # Contraint: A subject for a class must be taught by EXACTLY ONE teacher exclusively
            model.AddExactlyOne([Y[(c_id, s_id, t_id)] for t_id in qualified_teachers])
            
            # Constraint: If the user preferred a specific teacher, force lock them to this class
            if pref_t:
                if pref_t not in qualified_teachers:
                    return {
                        "status": "infeasible",
                        "message": f"Preferred teacher '{pref_t}' is not qualified for subject '{s_id}'.",
                        "timetables": None,
                        "generation_time_seconds": round(time.time() - start_time, 2)
                    }
                model.Add(Y[(c_id, s_id, pref_t)] == 1)
            
            # Constraint: A chosen teacher must teach exactly req_p periods (0 if not chosen)
            for t_id in qualified_teachers:
                vars_for_teacher = [Z[(c_id, s_id, t_id, d, p)] for d in range(num_days) for p in range(periods_per_day)]
                model.Add(sum(vars_for_teacher) == req_p * Y[(c_id, s_id, t_id)])
                
    # Space Constraint: A class cannot have overlapping subjects/teachers in the same slot
    for c_id in class_ids:
        for d in range(num_days):
            for p in range(periods_per_day):
                slot_vars = []
                for sub in [c for c in classes if c["class_id"] == c_id][0]["subjects"]:
                    s_id = sub["subject_id"]
                    for t_id in [t for t, q in teacher_qualifications.items() if s_id in q]:
                        slot_vars.append(Z[(c_id, s_id, t_id, d, p)])
                if slot_vars:
                    model.AddAtMostOne(slot_vars)
                    
    # Space Constraint: A teacher cannot teach two different classes at the same time
    for t_id in teacher_ids:
        for d in range(num_days):
            for p in range(periods_per_day):
                slot_vars = []
                for c in classes:
                    c_id = c["class_id"]
                    for sub in c["subjects"]:
                        s_id = sub["subject_id"]
                        if s_id in teacher_qualifications[t_id]:
                            slot_vars.append(Z[(c_id, s_id, t_id, d, p)])
                if slot_vars:
                    model.AddAtMostOne(slot_vars)
                    
    # Soft Constraint: Balanced workload - avoid having the same subject repeat constantly on the same day
    penalties = []
    for c in classes:
        c_id = c["class_id"]
        for sub in c["subjects"]:
            s_id = sub["subject_id"]
            qualified_t = [t for t, q in teacher_qualifications.items() if s_id in q]
            for d in range(num_days):
                daily_vars = []
                for t_id in qualified_t:
                    for p in range(periods_per_day):
                        daily_vars.append(Z[(c_id, s_id, t_id, d, p)])
                
                if daily_vars:
                    daily_sum = sum(daily_vars)
                    overload_penalty = model.NewIntVar(0, periods_per_day, f"penalty_{c_id}_{s_id}_{d}")
                    model.Add(overload_penalty >= daily_sum - 1)
                    penalties.append(overload_penalty * 10) 
                
    if penalties:
        model.Minimize(sum(penalties))
        
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 30.0
    
    status = solver.Solve(model)
    elapsed_time = time.time() - start_time
    
    if status == cp_model.OPTIMAL or status == cp_model.FEASIBLE:
        timetables = []
        teacher_assigned_periods = {t_id: 0 for t_id in teacher_ids}
        
        for c in classes:
            c_id = c["class_id"]
            slots = []
            for d in range(num_days):
                for p in range(periods_per_day):
                    for sub in c["subjects"]:
                        s_id = sub["subject_id"]
                        qualified_t = [t for t, q in teacher_qualifications.items() if s_id in q]
                        for t_id in qualified_t:
                            if solver.Value(Z[(c_id, s_id, t_id, d, p)]):
                                slots.append({
                                    "day": d + 1,
                                    "period": p + 1,
                                    "time_slot": time_slots[p],
                                    "subject_id": s_id,
                                    "teacher_id": t_id
                                })
                                teacher_assigned_periods[t_id] += 1
                                
            timetables.append({
                "class_id": c_id,
                "schedule": slots
            })
            
        utilization = []
        for t_id, count in teacher_assigned_periods.items():
            utilization.append({
                "teacher_id": t_id,
                "assigned_periods": count,
                "unused": count == 0
            })
            
        return {
            "status": "optimal" if status == cp_model.OPTIMAL else "feasible",
            "message": "Successfully generated timetable.",
            "timetables": timetables,
            "teacher_utilization": utilization,
            "generation_time_seconds": round(elapsed_time, 2)
        }
    else:
        return {
            "status": "infeasible",
            "message": "Insufficient or conflicting constraints! A teacher might be overbooked based on soft-overlaps, a preferred_teacher constraint couldn't be fulfilled, or period quotas cannot mathematically align into your Time Slots.",
            "timetables": None,
            "teacher_utilization": None,
            "generation_time_seconds": round(elapsed_time, 2)
        }
