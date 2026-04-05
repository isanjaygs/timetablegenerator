import sys
import json
from solver import generate_timetable

def main():
    test_data = {
        "num_days": 5,
        "periods_per_day": 6,
        "classes": [
            {
                "class_id": "AIML-A",
                "subjects": [
                    {"subject_id": "Math", "teacher_id": "T1", "required_periods": 6},
                    {"subject_id": "Physics", "teacher_id": "T2", "required_periods": 5},
                    {"subject_id": "Computer", "teacher_id": "T3", "required_periods": 6},
                    {"subject_id": "English", "teacher_id": "T4", "required_periods": 4}
                ]
            },
            {
                "class_id": "AIML-B",
                "subjects": [
                    {"subject_id": "Math", "teacher_id": "T1", "required_periods": 5},
                    {"subject_id": "Chemistry", "teacher_id": "T5", "required_periods": 6},
                    {"subject_id": "Computer", "teacher_id": "T3", "required_periods": 6},
                    {"subject_id": "English", "teacher_id": "T4", "required_periods": 4}
                ]
            }
        ]
    }
    
    print("Starting OR-Tools CP-SAT solver...")
    result = generate_timetable(test_data)
    
    print("\n--- SCHEDULE RESULTS ---")
    print(json.dumps(result, indent=2))
    
if __name__ == "__main__":
    main()
