import {
  StudentProfile,
  TeacherProfile,
  Department,
  Subject,
  RoutineItem,
  ExamScheduleItem,
  AttendanceRecord,
  Assignment,
  AssignmentSubmission,
  StudyMaterial,
  Notice,
  EventItem,
  ResultRecord,
  FeeRecord,
  LeaveRequest,
  ChatMessage,
  NotificationItem,
  SystemLog
} from './types';

export type FacultyRoleType = 'PRINCIPAL' | 'CI' | 'HOD' | 'TEACHER';
export type FacultyTrackType = 'ADMIN' | 'TECH' | 'NON_TECH';

export interface StaticFacultyEntry {
  id: string;
  name: string;
  email: string;
  role: FacultyRoleType;
  category: FacultyTrackType; // 'TECH' | 'NON_TECH' | 'ADMIN'
  designation: string;        // যেমন: Principal, Chief Instructor (CI), Department Head, Instructor
  department: string;         // কোন ডিপার্টমেন্টের
  departmentCode: string;     // যেমন: 'ADMIN', 'CST', 'ET', 'ENT', 'TCT', 'NON-TECH'
  isDepartmentHead: boolean;
  headOfDepartment?: string;  // কোন ডিপার্টমেন্টের হেড
  subjectSpecialty?: string;  // কী বিষয় পড়ান বা দায়িত্ব
  phone: string;
  officeRoom: string;
  qualification: string;
  officeHours: string;
  biography: string;
  avatar: string;             // ছবির পাথ: '/faculty/...'
}

export const INITIAL_DEPARTMENTS: Department[] = [
  {
    id: 'dept-cst',
    code: 'CST',
    name: 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (CST)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 52,
    iconName: 'Laptop'
  },
  {
    id: 'dept-et',
    code: 'ET',
    name: 'ইলেকট্রিক্যাল টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (ET)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 49,
    iconName: 'Zap'
  },
  {
    id: 'dept-electronics',
    code: 'ENT',
    name: 'ইলেকট্রনিক্স টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (ENT)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 51,
    iconName: 'Cpu'
  },
  {
    id: 'dept-telecom',
    code: 'TCT',
    name: 'টেলিকমিউনিকেশন টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (TCT)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 49,
    iconName: 'Radio'
  },
  {
    id: 'dept-civil',
    code: 'CIVIL',
    name: 'সিভিল টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (Civil)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 54,
    iconName: 'Building'
  },
  {
    id: 'dept-mech',
    code: 'MECH',
    name: 'মেকানিক্যাল টেকনোলজি',
    headName: 'বিভাগীয় প্রধান (Mech)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 52,
    iconName: 'Wrench'
  },
  {
    id: 'dept-non-tech',
    code: 'NON-TECH',
    name: 'নন-টেক ডিপার্টমেন্ট',
    headName: 'বিভাগীয় প্রধান (Non-Tech)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 15,
    iconName: 'BookOpen'
  },
  {
    id: 'dept-admin',
    code: 'ADMIN',
    name: 'প্রশাসন (Administration)',
    headName: 'অধ্যক্ষ (Principal)',
    totalStudents: 0,
    totalTeachers: 0,
    coursesCount: 0,
    iconName: 'Building'
  }
];

export const STATIC_FACULTY_MEMBERS: StaticFacultyEntry[] = [
  // =========================================================================
  // 1. PRINCIPAL (1 জন)
  // =========================================================================
  {
    id: 'prin-01',
    name: 'Eng.Abul Kalam Azad',
    email: 'engr.akazad318@gmail.com',
    role: 'PRINCIPAL',
    category: 'ADMIN',
    designation: 'Principal',
    department: 'Administration',
    departmentCode: 'ADMIN',
    isDepartmentHead: false,
    subjectSpecialty: 'Institutional Administration and Academic Supervision',
    phone: '+88 01999051771',
    officeRoom: 'Administrative Building - Room 201',
    qualification: 'PhD in Engineering Management, M.Sc. in EEE',
    officeHours: 'Sunday – Thursday (10:00 AM – 1:30 PM)',
    biography:
      'The principal oversees the overall administration and academic activities of the institution, ensuring quality education and effective management.',
    avatar: '/faculty/principal.jpg'
  },

  // =========================================================================
  // 2. CHIEF INSTRUCTORS / CI (2 জন)
  // =========================================================================
  {
    id: 'ci-01',
    name: 'Babul Kumar Bhattacharya',
    email: 'b.babul1984@gmail.com',
    role: 'CI',
    category: 'NON_TECH',
    designation: 'Chief Instructor',
    department: 'Academic In-charge (2nd Shift)',
    departmentCode: 'Null',
    isDepartmentHead: false,
    subjectSpecialty: 'Technical Academic Coordination and Lab Supervision',
    phone: '+88 01911283444',
    officeRoom: 'Administrative Building 1 - Room 205',
    qualification: '...',
    officeHours: 'Sunday – Thursday (01:30 AM – 5:30 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/ci-1.jpg'
  },
  {
    id: 'ci-02',
    name: 'Sanjit Kumar Mistri',
    email: 'sanjitjub@gmail.com',
    role: 'CI',
    category: 'NON_TECH',
    designation: 'Chief Instructor',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Examinations, Workshops, and Industrial Attachments',
    phone: '+88 01721003813',
    officeRoom: 'Academic Building 2',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:30 AM – 2:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/ci-2.png'
  },

  // =========================================================================
  // 3. DEPARTMENT HEADS / HoD
  // =========================================================================
  {
    id: 'hod-01',
    name: 'A S M Ashraful Haque',
    email: 'ashrafulrasel0@gmail.com',
    role: 'HOD',
    category: 'TECH',
    designation: 'Head of Department',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: true,
    headOfDepartment: 'Computer Science and Technology',
    subjectSpecialty: 'Key subjects in the CST department',
    phone: '+88 01767707747',
    officeRoom: 'Administrative Building 1 - Room 201',
    qualification: '...',
    officeHours: 'Sunday – Thursday (11:00 AM – 2:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/Hod-1.jpg'
  },
  {
    id: 'hod-02',
    name: 'Rezaul Karim',
    email: 'tauhid.talukder.nsu@gmail.com',
    role: 'HOD',
    category: 'TECH',
    designation: 'Head of Department (2nd Shift)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: true,
    headOfDepartment: 'Computer Science and Technology',
    subjectSpecialty: 'Key subjects in the CST department',
    phone: '+88 01910425882',
    officeRoom: 'Administrative Building 1 - Room 102',
    qualification: '...',
    officeHours: 'Sunday – Thursday (01:00 AM – 6:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/Hod-2.jpg'
  },
  {
    id: 'hod-03',
    name: 'Eng. Ajit Bachar',
    email: 'ajit14feb@gmail.com',
    role: 'HOD',
    category: 'TECH',
    designation: 'Head of Department',
    department: 'Electronics Technology',
    departmentCode: 'ENT',
    isDepartmentHead: true,
    headOfDepartment: 'Electronics Technology',
    subjectSpecialty: 'Key Topics in the ENT Department',
    phone: '+8801722525442',
    officeRoom: 'Administrative Building 1 - Room 405',
    qualification: '...',
    officeHours: 'Sunday – Thursday (11:00 AM – 2:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/Hod-3.jpg'
  },
  {
    id: 'hod-04',
    name: 'Eng. Ajit Bachar',
    email: 'ajit14feb@gmail.com',
    role: 'HOD',
    category: 'TECH',
    designation: 'Head of Department',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: true,
    headOfDepartment: 'Electrical Technology',
    subjectSpecialty: 'Key Topics in the ET Department',
    phone: '+88 01722525442',
    officeRoom: 'Administrative Building 1 - Room 405',
    qualification: '...',
    officeHours: 'Sunday – Thursday (11:00 AM – 2:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/Hod-3.jpg'
  },
  {
    id: 'hod-05',
    name: 'ASM Ashraful Haque',
    email: 'ashrafulrasel0@gmail.com',
    role: 'HOD',
    category: 'TECH',
    designation: 'Head of Department',
    department: 'Telecommunication Technology',
    departmentCode: 'TCT',
    isDepartmentHead: true,
    headOfDepartment: 'Telecommunication Technology',
    subjectSpecialty: 'Key Topics in the TCT Department',
    phone: '+88 01767707747',
    officeRoom: 'Administrative Building 1 - Room 201',
    qualification: '...',
    officeHours: 'Sunday – Thursday (11:00 AM – 2:00 PM)',
    biography: 'Coordinates the academic curriculum, training, and departmental activities.',
    avatar: '/faculty/Hod-3.jpg'
  },

  // =========================================================================
  // 4. TECH TEACHERS
  // =========================================================================
  {
    id: 'tch-01',
    name: 'Md. Abdur Rahman',
    email: 'arsumonmole@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: false,
    subjectSpecialty: 'Programming & DataComunication',
    phone: '+88 01681335391',
    officeRoom: 'CST Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/tech-1.jpg'
  },
  {
    id: 'tch-02',
    name: 'Eng. Moudud Ahmad Murad',
    email: 'mam88t@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Instructor (Tech)',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Instrumentation and Process Control',
    phone: '+88 01943648288',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/tech-3.jpg'
  },
  {
    id: 'tch-03',
    name: 'Engineer Md. Tota Islam',
    email: 'totaislam1403110@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Instrumentation and Process Control',
    phone: '+88 01521477928',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/tech-2.jpg'
  },
  {
    id: 'tch-04',
    name: 'M A Mamun',
    email: 'mamamun.cse@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: false,
    subjectSpecialty: 'Programming & Database',
    phone: '+88 01518921703',
    officeRoom: 'CST Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jic-1.jpg'
  },
  {
    id: 'tch-05',
    name: 'Abu Naim Md. Tanzil Alam',
    email: 'abunayem.cse.official@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: false,
    subjectSpecialty: 'Web Design & Development',
    phone: '+88 01797865223',
    officeRoom: 'CST Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jic-2.jpg'
  },
  {
    id: 'tch-06',
    name: 'Md. Mofizar Rahman',
    email: 'mafizarrahman95@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: false,
    subjectSpecialty: 'Programming',
    phone: '+88 01772270436',
    officeRoom: 'CST Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jic-3.jpg'
  },
  {
    id: 'tch-07',
    name: 'Md. Rabiul Islam',
    email: 'rabiulislam101.official@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Computer Science and Technology',
    departmentCode: 'CST',
    isDepartmentHead: false,
    subjectSpecialty: 'Programming & Database',
    phone: '+88 01736067808',
    officeRoom: 'CST Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jic-4.jpg'
  },
  {
    id: 'tch-08',
    name: 'Md. Sohag Ahmed',
    email: 'mahbub.tpi99@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Telecommunication Technology',
    departmentCode: 'TCT',
    isDepartmentHead: false,
    subjectSpecialty: 'NetWorking & Communication',
    phone: '+88 01779257738',
    officeRoom: 'TCT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiteli-1.jpg'
  },
  {
    id: 'tch-09',
    name: 'Eng. Mohsin Miah',
    email: 'mohsinahmedalif@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Telecommunication Technology',
    departmentCode: 'TCT',
    isDepartmentHead: false,
    subjectSpecialty: 'Communication & Networking',
    phone: '+88 01743453598',
    officeRoom: 'TCT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiteli-2.jpg'
  },
  {
    id: 'tch-10',
    name: 'Md. Tareq Rahman',
    email: 'tarekrahmaneee4@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electronics Technology',
    departmentCode: 'ENT',
    isDepartmentHead: false,
    subjectSpecialty: 'Digital Electronics',
    phone: '+88 01312335692',
    officeRoom: 'ENT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jient-1.jpg'
  },
  {
    id: 'tch-11',
    name: 'Eng. Mamun Raihan',
    email: 'mamunrayhan99@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electronics Technology',
    departmentCode: 'ENT',
    isDepartmentHead: false,
    subjectSpecialty: 'Basic Electronics',
    phone: '+88 01762372669',
    officeRoom: 'ENT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jient-2.jpg'
  },
  {
    id: 'tch-12',
    name: 'Mithun Haldar',
    email: 'hkmkhjps@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electronics Technology',
    departmentCode: 'ENT',
    isDepartmentHead: false,
    subjectSpecialty: 'Electronics & Materials',
    phone: '+88 01568079482',
    officeRoom: 'ENT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jient-3.jpg'
  },
  {
    id: 'tch-13',
    name: 'Md. Delwar Hossain',
    email: 'delwarbd34@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electronics Technology',
    departmentCode: 'ENT',
    isDepartmentHead: false,
    subjectSpecialty: 'Electrical & Electronics',
    phone: '+88 01937434803',
    officeRoom: 'ENT Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiet-1.jpg'
  },
  {
    id: 'tch-14',
    name: 'Sujan Gazi',
    email: 'sujangazi15@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Electrical Materials',
    phone: '+88 01936685452',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiet-2.jpg'
  },
  {
    id: 'tch-15',
    name: 'Azizul Haque',
    email: 'azizulhaque141327@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Electrical Machines',
    phone: '+88 01629763377',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiet-3.jpg'
  },
  {
    id: 'tch-16',
    name: 'Eng. Md. Abul Khayer',
    email: 'abulkhaer337@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Electrical Machines & Power Systems',
    phone: '+88 01723707262',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiet-4.jpg'
  },
  {
    id: 'tch-17',
    name: 'Mintu Chandra Bepari',
    email: 'zhsustmintu@gmail.com',
    role: 'TEACHER',
    category: 'TECH',
    designation: 'Junior Instructor (Tech)',
    department: 'Electrical Technology',
    departmentCode: 'ET',
    isDepartmentHead: false,
    subjectSpecialty: 'Electrical Circuits',
    phone: '+88 01768682042',
    officeRoom: 'ET Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts theory classes and lab sessions in technical subjects.',
    avatar: '/faculty/jiet-5.jpg'
  },

  // =========================================================================
  // 5. NON-TECH TEACHERS
  // =========================================================================
  {
    id: 'nontech-01',
    name: 'Mithun Das',
    email: 'mithundasmath93@gmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Mathematics / Physics',
    phone: '+88 01924497662',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-1.jpg'
  },
  {
    id: 'nontech-02',
    name: 'Mintu Baroi',
    email: '...',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Mathematics',
    phone: '+88 01732574039',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-2.jpg'
  },
  {
    id: 'nontech-03',
    name: 'Mohammad Rahikul Islam',
    email: 'rahikul.islam.rahik@gmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Marketing / Business Studies',
    phone: '+88 01840778059',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-3.jpg'
  },
  {
    id: 'nontech-04',
    name: 'Aniruddha Chakraborty',
    email: 'chakrabartyani05@gmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Chemistry / Physics',
    phone: '+88 01716731213',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-4.jpg'
  },
  {
    id: 'nontech-05',
    name: 'Mohammad Nuruddin Zaman',
    email: 'nur17037@gmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Accounting',
    phone: '+88 01721954431',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-5.jpg'
  },
  {
    id: 'nontech-06',
    name: 'Sanowar Hossain Kabiraj',
    email: 'kmsanowarhossen@gmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'English',
    phone: '+88 01751611318',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-6.jpg'
  },
  {
    id: 'nontech-07',
    name: 'Sheikh Tarikul Islam',
    email: 'sajol070988@protonmail.com',
    role: 'TEACHER',
    category: 'NON_TECH',
    designation: 'Junior Instructor (Non-Tech)',
    department: 'Non-Tech Department',
    departmentCode: 'NON-TECH',
    isDepartmentHead: false,
    subjectSpecialty: 'Mathematics / Physics',
    phone: '+88 01912058979',
    officeRoom: 'Non-Tech Teachers Room',
    qualification: '...',
    officeHours: 'Sunday – Thursday (10:00 AM – 2:00 PM)',
    biography: 'Conducts non-technical academic courses and student guidance.',
    avatar: '/faculty/jinon-tech-7.jpg'
  }
];

export function mapStaticFacultyToTeacherProfile(member: StaticFacultyEntry): TeacherProfile {
  return {
    id: member.id,
    userId: '',
    name: member.name,
    email: member.email,
    avatar: member.avatar,
    designation: member.designation,
    department:
      member.department === 'Null'
        ? member.departmentCode === 'ET' || member.departmentCode === 'EEE'
          ? 'Electrical Technology'
          : 'Academic Administration'
        : member.department,
    departmentCode: member.departmentCode,
    category: member.category,
    role: member.role,
    isDepartmentHead: member.isDepartmentHead,
    subjectSpecialty: member.subjectSpecialty,
    faculty:
      member.category === 'NON_TECH'
        ? 'নন-টেক (Non-Tech)'
        : member.category === 'TECH'
          ? 'টেকনিক্যাল (Tech)'
          : 'প্রশাসন (Admin)',
    subjects: member.subjectSpecialty ? [member.subjectSpecialty] : [],
    phone: member.phone,
    mobilePhone: member.phone,
    officeRoom: member.officeRoom,
    qualification: member.qualification,
    experienceYears:
      member.role === 'PRINCIPAL' ? 15 : member.role === 'CI' ? 12 : member.role === 'HOD' ? 10 : 5,
    biography: member.biography,
    officeHours: member.officeHours,
    isPrincipal: member.role === 'PRINCIPAL',
    isHOD: member.role === 'HOD' || Boolean(member.isDepartmentHead),
    isAdmin: false,
  };
}

// বিদ্যমান TeacherProfile[] অ্যারের সাথে যুক্ত করার জন্য
export const INITIAL_TEACHERS: TeacherProfile[] =
  STATIC_FACULTY_MEMBERS.map(mapStaticFacultyToTeacherProfile);

export const INITIAL_STUDENTS: StudentProfile[] = [];
export const INITIAL_SUBJECTS: Subject[] = [];
export const INITIAL_ROUTINE: RoutineItem[] = [];
export const INITIAL_EXAM_SCHEDULE: ExamScheduleItem[] = [];
export const INITIAL_NOTICES: Notice[] = [];
export const INITIAL_ASSIGNMENTS: Assignment[] = [];
export const INITIAL_SUBMISSIONS: AssignmentSubmission[] = [];
export const INITIAL_STUDY_MATERIALS: StudyMaterial[] = [];
export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];
export const INITIAL_RESULTS: ResultRecord[] = [];
export const INITIAL_FEES: FeeRecord[] = [];
export const INITIAL_LEAVE_REQUESTS: LeaveRequest[] = [];
export const INITIAL_EVENTS: EventItem[] = [];
export const INITIAL_CHAT: ChatMessage[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];
export const INITIAL_SYSTEM_LOGS: SystemLog[] = [];

export const CAMPUS_FACILITIES: any[] = [];
export const CAMPUS_GALLERY: any[] = [];