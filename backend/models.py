from pydantic import BaseModel, Field
from typing import List, Optional

class TeacherConfig(BaseModel):
    teacher_id: str
    qualified_subjects: List[str]

class SubjectRequirement(BaseModel):
    subject_id: str
    required_periods: int
    preferred_teacher: Optional[str] = None

class ClassConfig(BaseModel):
    class_id: str
    subjects: List[SubjectRequirement]

class TimetableRequest(BaseModel):
    num_days: int = Field(default=5, ge=1, le=7)
    time_slots: List[str]
    teachers: List[TeacherConfig]
    classes: List[ClassConfig]

class ScheduledSlot(BaseModel):
    day: int
    period: int
    time_slot: str
    subject_id: str
    teacher_id: str

class ClassTimetable(BaseModel):
    class_id: str
    schedule: List[ScheduledSlot]

class TeacherUtilization(BaseModel):
    teacher_id: str
    assigned_periods: int
    unused: bool

class TimetableResponse(BaseModel):
    status: str
    message: str
    timetables: Optional[List[ClassTimetable]] = None
    teacher_utilization: Optional[List[TeacherUtilization]] = None
    generation_time_seconds: Optional[float] = None
