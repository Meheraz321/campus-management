import { Department, Subject } from '../types';
import {
  SEMESTER_OPTIONS,
  extractDepartmentKey,
  normalizeDigits,
  normalizeSemesterLabel,
} from './academicUtils';

export type BtebTechKey = 'CST' | 'ET' | 'ENT' | 'TCT' | 'CIVIL' | 'MECH';

export type BtebSubjectCategory = 'CORE' | 'GENERAL' | 'SCIENCE_MATH' | 'PROJECT';

export interface BtebCourseEntry {
  code: string;
  name: string;
  nameBn: string;
  theoryHours: number;
  practicalHours: number;
  credits: number;
  totalMarks: number;
  category: BtebSubjectCategory;
}

export interface BtebSubjectItem extends BtebCourseEntry {
  id: string;
  techKey: BtebTechKey;
  techCode: string;
  techName: string;
  techNameBn: string;
  semester: string;
  semesterNumber: number;
}

export interface BtebTechMeta {
  key: BtebTechKey;
  btebCode: string;
  shortCode: string;
  name: string;
  nameBn: string;
  regulation: string;
}

export const BTEB_TECH_CATALOG: Record<BtebTechKey, BtebTechMeta> = {
  CST: {
    key: 'CST',
    btebCode: '85',
    shortCode: 'CST',
    name: 'Computer Science & Technology',
    nameBn: 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
  ET: {
    key: 'ET',
    btebCode: '67',
    shortCode: 'ET',
    name: 'Electrical Technology',
    nameBn: 'ইলেকট্রিক্যাল টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
  ENT: {
    key: 'ENT',
    btebCode: '68',
    shortCode: 'ENT',
    name: 'Electronics Technology',
    nameBn: 'ইলেকট্রনিক্স টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
  TCT: {
    key: 'TCT',
    btebCode: '94',
    shortCode: 'TCT',
    name: 'Telecommunication Technology',
    nameBn: 'টেলিকমিউনিকেশন টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
  CIVIL: {
    key: 'CIVIL',
    btebCode: '64',
    shortCode: 'CIVIL',
    name: 'Civil Technology',
    nameBn: 'সিভিল টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
  MECH: {
    key: 'MECH',
    btebCode: '70',
    shortCode: 'MECH',
    name: 'Mechanical Technology',
    nameBn: 'মেকানিক্যাল টেকনোলজি',
    regulation: 'Probidhan-2022',
  },
};

const c = (
  code: string,
  name: string,
  nameBn: string,
  t: number,
  p: number,
  credits: number,
  category: BtebSubjectCategory = 'CORE'
): BtebCourseEntry => ({
  code,
  name,
  nameBn,
  theoryHours: t,
  practicalHours: p,
  credits,
  totalMarks: credits * 50,
  category,
});

// Official BTEB Diploma-in-Engineering Probidhan-2022 Curriculum (1st – 8th Semester)
export const BTEB_CURRICULUM_2022: Record<BtebTechKey, Record<number, BtebCourseEntry[]>> = {
  // =========================================================================
  // 1. COMPUTER SCIENCE & TECHNOLOGY (BTEB Code: 85 / 66)
  // =========================================================================
  CST: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'CORE'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('28521', 'Python Programming', 'পাইথন প্রোগ্রামিং', 2, 3, 3, 'CORE'),
      c('28522', 'Computer Graphics Design-I', 'কম্পিউটার গ্রাফিক্স ডিজাইন-১', 0, 6, 2, 'CORE'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
    ],
    3: [
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('28531', 'Application Development Using Python', 'পাইথন অ্যাপ্লিকেশন ডেভেলপমেন্ট', 2, 3, 3, 'CORE'),
      c('28532', 'Computer Graphics Design-II', 'কম্পিউটার গ্রাফিক্স ডিজাইন-২', 0, 3, 1, 'CORE'),
      c('28533', 'IT Support Services', 'আইটি সাপোর্ট সার্ভিসেস', 2, 6, 4, 'CORE'),
      c('26831', 'Digital Electronics-I', 'ডিজিটাল ইলেকট্রনিক্স-১', 2, 3, 3, 'CORE'),
    ],
    4: [
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('28541', 'Java Programming', 'জাভা প্রোগ্রামিং', 2, 3, 3, 'CORE'),
      c('28542', 'Data Structure & Algorithm', 'ডেটা স্ট্রাকচার অ্যান্ড অ্যালগরিদম', 2, 3, 3, 'CORE'),
      c('28543', 'Computer Peripherals & Interfacing', 'কম্পিউটার পেরিফেরালস ও ইন্টারফেসিং', 3, 3, 4, 'CORE'),
      c('28544', 'Web Design & Development-I', 'ওয়েব ডিজাইন অ্যান্ড ডেভেলপমেন্ট-১', 1, 6, 3, 'CORE'),
      c('26841', 'Digital Electronics-II', 'ডিজিটাল ইলেকট্রনিক্স-২', 2, 3, 3, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি (এনভায়রনমেন্টাল স্টাডিজ)', 2, 3, 3, 'GENERAL'),
    ],
    5: [
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('28551', 'Application Development Using Java', 'জাভা অ্যাপ্লিকেশন ডেভেলপমেন্ট', 2, 3, 3, 'CORE'),
      c('28552', 'Web Design & Development-II', 'ওয়েব ডিজাইন অ্যান্ড ডেভেলপমেন্ট-২', 1, 6, 3, 'CORE'),
      c('28553', 'Computer Architecture & Microprocessor', 'কম্পিউটার আর্কিটেকচার ও মাইক্রোপ্রসেসর', 3, 3, 4, 'CORE'),
      c('28554', 'Data Communication', 'ডেটা কমিউনিকেশন', 3, 3, 4, 'CORE'),
      c('28555', 'Operating System', 'অপারেটিং সিস্টেম', 2, 3, 3, 'CORE'),
      c('28556', 'Project Work-I', 'প্রজেক্ট ওয়ার্ক-১', 0, 3, 1, 'PROJECT'),
    ],
    6: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('28561', 'Database Management System', 'ডেটাবেজ ম্যানেজমেন্ট সিস্টেম (DBMS)', 2, 3, 3, 'CORE'),
      c('28562', 'Computer Networking', 'কম্পিউটার নেটওয়ার্কিং', 2, 3, 3, 'CORE'),
      c('28563', 'Sensor & IoT System', 'সেন্সর অ্যান্ড আইওটি সিস্টেম', 2, 3, 3, 'CORE'),
      c('28564', 'Microcontroller Based System Design & Development', 'মাইক্রোকন্ট্রোলার সিস্টেম ডিজাইন', 2, 6, 4, 'CORE'),
      c('28565', 'Surveillance Security System', 'সার্ভেইলেন্স সিকিউরিটি সিস্টেম', 1, 3, 2, 'CORE'),
      c('28566', 'Web Development Project', 'ওয়েব ডেভেলপমেন্ট প্রজেক্ট', 0, 3, 1, 'PROJECT'),
    ],
    7: [
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('28571', 'Digital Marketing Technique', 'ডিজিটাল মার্কেটিং টেকনিক', 2, 3, 3, 'CORE'),
      c('28572', 'Network Administration & Services', 'নেটওয়ার্ক অ্যাডমিনিস্ট্রেশন ও সার্ভিসেস', 3, 3, 4, 'CORE'),
      c('28573', 'Cyber Security & Ethics', 'সাইবার সিকিউরিটি অ্যান্ড এথিক্স', 2, 3, 3, 'CORE'),
      c('28574', 'Apps Development Project', 'অ্যাপস ডেভেলপমেন্ট প্রজেক্ট', 0, 6, 2, 'PROJECT'),
      c('28575', 'Multimedia & Animation', 'মাল্টিমিডিয়া অ্যান্ড অ্যানিমেশন', 2, 3, 3, 'CORE'),
      c('28576', 'Project Work-II', 'প্রজেক্ট ওয়ার্ক-২', 0, 6, 2, 'PROJECT'),
    ],
    8: [
      c('28581', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },

  // =========================================================================
  // 2. ELECTRICAL TECHNOLOGY (BTEB Code: 67)
  // =========================================================================
  ET: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
      c('26712', 'Electrical Engineering Materials', 'ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং ম্যাটেরিয়ালস', 2, 0, 2, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('26721', 'Electrical Circuits-I', 'ইলেকট্রিক্যাল সার্কিটস-১', 3, 3, 4, 'CORE'),
      c('26722', 'Electrical Engineering Drawing', 'ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং ড্রয়িং', 1, 6, 3, 'CORE'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
    ],
    3: [
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'GENERAL'),
      c('26731', 'Electrical Circuits-II', 'ইলেকট্রিক্যাল সার্কিটস-২', 3, 3, 4, 'CORE'),
      c('26732', 'Electrical Appliances', 'ইলেকট্রিক্যাল অ্যাপ্লায়েন্সেস', 2, 3, 3, 'CORE'),
      c('26833', 'Industrial Electronics', 'ইন্ডাস্ট্রিয়াল ইলেকট্রনিক্স', 3, 3, 4, 'CORE'),
    ],
    4: [
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('26741', 'Electrical Installation, Planning and Estimating', 'ইলেকট্রিক্যাল ইনস্টলেশন, প্ল্যানিং ও এস্টিমেটিং', 3, 3, 4, 'CORE'),
      c('26742', 'DC Machine', 'ডিসি মেশিন', 3, 3, 4, 'CORE'),
      c('26743', 'Electrical Engineering Project-I', 'ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং প্রজেক্ট-১', 0, 6, 2, 'PROJECT'),
      c('26845', 'Digital Electronics', 'ডিজিটাল ইলেকট্রনিক্স', 3, 3, 4, 'CORE'),
      c('27044', 'Applied Mechanics', 'অ্যাপ্লায়েড মেকানিক্স', 2, 3, 3, 'SCIENCE_MATH'),
    ],
    5: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('26751', 'Generation of Electrical Power', 'জেনারেশন অব ইলেকট্রিক্যাল পাওয়ার', 3, 3, 4, 'CORE'),
      c('26752', 'Electrical & Electronic Measurements-I', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-১', 2, 3, 3, 'CORE'),
      c('26753', 'Testing and Maintenance of Electrical Equipments', 'টেস্টিং ও মেইনটেন্যান্স অব ইলেকট্রিক্যাল ইকুইপমেন্ট', 2, 3, 3, 'CORE'),
      c('26754', 'Electrical Engineering Project-II', 'ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং প্রজেক্ট-২', 0, 6, 2, 'PROJECT'),
      c('26853', 'Microprocessor & Microcontroller', 'মাইক্রোপ্রসেসর ও মাইক্রোকন্ট্রোলার', 3, 3, 4, 'CORE'),
    ],
    6: [
      c('28567', 'Programming in C', 'প্রোগ্রামিং ইন সি', 2, 3, 3, 'CORE'),
      c('26761', 'AC Machine-I', 'এসি মেশিন-১', 3, 3, 4, 'CORE'),
      c('26762', 'Transmission and Distribution of Electrical Power-I', 'পাওয়ার ট্রান্সমিশন অ্যান্ড ডিস্ট্রিবিউশন-১', 3, 3, 4, 'CORE'),
      c('26763', 'Electrical & Electronic Measurements-II', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-২', 2, 3, 3, 'CORE'),
      c('26842', 'Communication Engineering', 'কমিউনিকেশন ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি', 2, 3, 3, 'GENERAL'),
    ],
    7: [
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('26771', 'AC Machine-II', 'এসি মেশিন-২', 3, 3, 4, 'CORE'),
      c('26772', 'Transmission and Distribution of Electrical Power-II', 'পাওয়ার ট্রান্সমিশন অ্যান্ড ডিস্ট্রিবিউশন-২', 3, 3, 4, 'CORE'),
      c('26773', 'Switch Gear and Protection', 'সুইচ গিয়ার অ্যান্ড প্রোটেকশন', 3, 3, 4, 'CORE'),
      c('26774', 'Electrical Engineering Project-III', 'ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং প্রজেক্ট-৩', 0, 6, 2, 'PROJECT'),
      c('26875', 'Automation Engineering & PLC', 'অটোমেশন ইঞ্জিনিয়ারিং অ্যান্ড পিএলসি', 3, 3, 4, 'CORE'),
    ],
    8: [
      c('26781', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },

  // =========================================================================
  // 3. ELECTRONICS TECHNOLOGY (BTEB Code: 68)
  // =========================================================================
  ENT: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('26721', 'Electrical Circuits-I', 'ইলেকট্রিক্যাল সার্কিটস-১', 3, 3, 4, 'CORE'),
      c('26821', 'Electronic Devices and Circuits', 'ইলেকট্রনিক ডিভাইসেস অ্যান্ড সার্কিটস', 2, 3, 3, 'CORE'),
    ],
    3: [
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('26731', 'Electrical Circuits-II', 'ইলেকট্রিক্যাল সার্কিটস-২', 3, 3, 4, 'CORE'),
      c('26831', 'Digital Electronics-I', 'ডিজিটাল ইলেকট্রনিক্স-১', 2, 3, 3, 'CORE'),
      c('26832', 'Power Electronics', 'পাওয়ার ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'GENERAL'),
    ],
    4: [
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('26741', 'Electrical Installation, Planning and Estimating', 'ইলেকট্রিক্যাল ইনস্টলেশন ও এস্টিমেটিং', 3, 3, 4, 'CORE'),
      c('26742', 'DC Machine', 'ডিসি মেশিন', 3, 3, 4, 'CORE'),
      c('26841', 'Digital Electronics-II', 'ডিজিটাল ইলেকট্রনিক্স-২', 2, 3, 3, 'CORE'),
      c('26842', 'Communication Engineering', 'কমিউনিকেশন ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26843', 'Networks, Filters and Transmission Lines', 'নেটওয়ার্কস, ফিল্টারস ও ট্রান্সমিশন লাইন', 2, 3, 3, 'CORE'),
      c('26844', 'Electronic Servicing', 'ইলেকট্রনিক সার্ভিসিং', 1, 3, 2, 'CORE'),
    ],
    5: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('28567', 'Programming in C', 'প্রোগ্রামিং ইন সি', 2, 3, 3, 'CORE'),
      c('26751', 'Generation of Electrical Power', 'জেনারেশন অব ইলেকট্রিক্যাল পাওয়ার', 3, 3, 4, 'CORE'),
      c('26752', 'Electrical & Electronic Measurements-I', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-১', 2, 3, 3, 'CORE'),
      c('26851', 'Television Engineering', 'টেলিভিশন ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26852', 'Electronic Appliances', 'ইলেকট্রনিক অ্যাপ্লায়েন্সেস', 2, 3, 3, 'CORE'),
      c('28654', 'Bio-Medical Instruments', 'বায়ো-মেডিকেল ইনস্ট্রুমেন্টস', 2, 3, 3, 'CORE'),
    ],
    6: [
      c('26761', 'AC Machine-I', 'এসি মেশিন-১', 3, 3, 4, 'CORE'),
      c('26763', 'Electrical & Electronic Measurements-II', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-২', 2, 3, 3, 'CORE'),
      c('26762', 'Transmission and Distribution of Electrical Power-I', 'পাওয়ার ট্রান্সমিশন অ্যান্ড ডিস্ট্রিবিউশন', 3, 3, 4, 'CORE'),
      c('26861', 'TV Studio and Broadcasting', 'টিভি স্টুডিও অ্যান্ড ব্রডকাস্টিং', 2, 3, 3, 'CORE'),
      c('26862', 'Microcontroller and Embedded System', 'মাইক্রোকন্ট্রোলার ও এমবেডেড সিস্টেম', 2, 3, 3, 'CORE'),
      c('26863', 'PCB Design and Prototyping', 'পিসিবি ডিজাইন ও প্রোটোটাইপিং', 1, 6, 3, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি', 2, 3, 3, 'GENERAL'),
    ],
    7: [
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('26771', 'AC Machine-II', 'এসি মেশিন-২', 3, 3, 4, 'CORE'),
      c('26871', 'Microwave Radar and Navigation Aids', 'মাইক্রোওয়েভ রাডার ও নেভিগেশন এইডস', 2, 3, 3, 'CORE'),
      c('26872', 'Industrial Automation and PLC', 'ইন্ডাস্ট্রিয়াল অটোমেশন অ্যান্ড পিএলসি', 3, 3, 4, 'CORE'),
      c('26873', 'Control System and Robotics', 'কন্ট্রোল সিস্টেম অ্যান্ড রোবোটিক্স', 2, 3, 3, 'CORE'),
      c('26874', 'Electronic Project', 'ইলেকট্রনিক প্রজেক্ট', 0, 6, 2, 'PROJECT'),
    ],
    8: [
      c('26881', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },

  // =========================================================================
  // 4. TELECOMMUNICATION TECHNOLOGY (BTEB Code: 94)
  // =========================================================================
  TCT: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
      c('29411', 'Basics of Telecommunication', 'বেসিকস অব টেলিকমিউনিকেশন', 2, 3, 3, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('26721', 'Electrical Circuits-I', 'ইলেকট্রিক্যাল সার্কিটস-১', 3, 3, 4, 'CORE'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
    ],
    3: [
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'GENERAL'),
      c('26731', 'Electrical Circuits-II', 'ইলেকট্রিক্যাল সার্কিটস-২', 3, 3, 4, 'CORE'),
      c('26821', 'Electronic Devices and Circuits', 'ইলেকট্রনিক ডিভাইসেস অ্যান্ড সার্কিটস', 2, 3, 3, 'CORE'),
      c('29431', 'Telecom Workshop and Outside Plant', 'টেলিকম ওয়ার্কশপ ও আউটসাইড প্ল্যান্ট', 2, 6, 4, 'CORE'),
    ],
    4: [
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('28567', 'Programming in C', 'প্রোগ্রামিং ইন সি', 2, 3, 3, 'CORE'),
      c('26741', 'Electrical Installation, Planning and Estimating', 'ইলেকট্রিক্যাল ইনস্টলেশন ও এস্টিমেটিং', 3, 3, 4, 'CORE'),
      c('26845', 'Digital Electronics', 'ডিজিটাল ইলেকট্রনিক্স', 3, 3, 4, 'CORE'),
      c('29441', 'Radio and TV Engineering', 'রেডিও অ্যান্ড টিভি ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('29442', 'IT Support and IoT Basics', 'আইটি সাপোর্ট ও আইওটি বেসিকস', 2, 3, 3, 'CORE'),
      c('29443', 'Data Communications and Networking', 'ডেটা কমিউনিকেশন অ্যান্ড নেটওয়ার্কিং', 2, 3, 3, 'CORE'),
    ],
    5: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('26742', 'DC Machine', 'ডিসি মেশিন', 3, 3, 4, 'CORE'),
      c('26751', 'Generation of Electrical Power', 'জেনারেশন অব ইলেকট্রিক্যাল পাওয়ার', 3, 3, 4, 'CORE'),
      c('26752', 'Electrical & Electronic Measurements-I', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-১', 2, 3, 3, 'CORE'),
      c('26853', 'Microprocessor & Microcontroller', 'মাইক্রোপ্রসেসর ও মাইক্রোকন্ট্রোলার', 3, 3, 4, 'CORE'),
      c('29451', 'Multimedia and Webpage Design', 'মাল্টিমিডিয়া অ্যান্ড ওয়েবপেজ ডিজাইন', 1, 3, 2, 'CORE'),
    ],
    6: [
      c('26761', 'AC Machine-I', 'এসি মেশিন-১', 3, 3, 4, 'CORE'),
      c('26763', 'Electrical & Electronic Measurements-II', 'ইলেকট্রিক্যাল ও ইলেকট্রনিক মেজারমেন্টস-২', 2, 3, 3, 'CORE'),
      c('26764', 'Transmission and Distribution of Electrical Power', 'পাওয়ার ট্রান্সমিশন অ্যান্ড ডিস্ট্রিবিউশন', 3, 3, 4, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি', 2, 3, 3, 'GENERAL'),
      c('29462', 'Wireless and Mobile Communication', 'ওয়্যারলেস ও মোবাইল কমিউনিকেশন', 3, 3, 4, 'CORE'),
      c('29463', 'Signals and Switching System', 'সিগন্যালস অ্যান্ড সুইচিং সিস্টেম', 2, 3, 3, 'CORE'),
    ],
    7: [
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('26771', 'AC Machine-II', 'এসি মেশিন-২', 3, 3, 4, 'CORE'),
      c('26773', 'Switch Gear and Protection', 'সুইচ গিয়ার অ্যান্ড প্রোটেকশন', 3, 3, 4, 'CORE'),
      c('29471', 'Microwave Engineering and Antennas', 'মাইক্রোওয়েভ ইঞ্জিনিয়ারিং ও অ্যান্টেনা', 2, 3, 3, 'CORE'),
      c('29472', 'Optical Fiber Communication', 'অপটিক্যাল ফাইবার কমিউনিকেশন', 2, 3, 3, 'CORE'),
      c('29473', 'Satellite Communication and RADAR', 'স্যাটেলাইট কমিউনিকেশন ও রাডার', 2, 3, 3, 'CORE'),
    ],
    8: [
      c('29481', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },

  // =========================================================================
  // 5. CIVIL TECHNOLOGY (BTEB Code: 64)
  // =========================================================================
  CIVIL: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('26411', 'Civil Engineering Materials', 'সিভিল ইঞ্জিনিয়ারিং ম্যাটেরিয়ালস', 2, 3, 3, 'CORE'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('26421', 'Civil Engineering Drawing', 'সিভিল ইঞ্জিনিয়ারিং ড্রয়িং', 1, 6, 3, 'CORE'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
      c('27011', 'Basic Workshop Practice', 'বেসিক ওয়ার্কশপ প্র্যাকটিস', 0, 3, 1, 'CORE'),
    ],
    3: [
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('26431', 'Structural Mechanics', 'স্ট্রাকচারাল মেকানিক্স', 3, 3, 4, 'CORE'),
      c('26432', 'Surveying-I', 'সার্ভেয়িং-১', 2, 3, 3, 'CORE'),
      c('26433', 'Construction Process-I', 'কনস্ট্রাকশন প্রসেস-১', 2, 3, 3, 'CORE'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'GENERAL'),
    ],
    4: [
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('26441', 'Construction Process-II', 'কনস্ট্রাকশন প্রসেস-২', 2, 3, 3, 'CORE'),
      c('26442', 'Estimating & Costing-I', 'এস্টিমেটিং অ্যান্ড কস্টিং-১', 2, 3, 3, 'CORE'),
      c('26443', 'Civil CAD-I', 'সিভিল ক্যাড-১', 0, 6, 2, 'CORE'),
      c('26444', 'Surveying-II', 'সার্ভেয়িং-২', 2, 3, 3, 'CORE'),
      c('26445', 'Geotechnical Engineering', 'জিওটেকনিক্যাল ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26446', 'Hydrology', 'হাইড্রোলজি', 2, 0, 2, 'CORE'),
      c('26521', 'Wood Workshop Practice', 'উড ওয়ার্কশপ প্র্যাকটিস', 0, 3, 1, 'CORE'),
    ],
    5: [
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('26451', 'Foundation Engineering', 'ফাউন্ডেশন ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26452', 'Civil CAD-II', 'সিভিল ক্যাড-২', 0, 6, 2, 'CORE'),
      c('26453', 'Surveying-III', 'সার্ভেয়িং-৩', 2, 3, 3, 'CORE'),
      c('26454', 'Theory of Structure', 'থিওরি অব স্ট্রাকচার', 3, 3, 4, 'CORE'),
      c('26455', 'Water Supply Engineering', 'ওয়াটার সাপ্লাই ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26456', 'Hydraulics', 'হাইড্রোলিক্স', 3, 3, 4, 'CORE'),
    ],
    6: [
      c('26461', 'Water Resources Engineering', 'ওয়াটার রিসোর্সেস ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26462', 'Advance Surveying', 'অ্যাডভান্স সার্ভেয়িং', 2, 3, 3, 'CORE'),
      c('26463', 'Transportation Engineering-I', 'ট্রান্সপোর্টেশন ইঞ্জিনিয়ারিং-১', 2, 3, 3, 'CORE'),
      c('26464', 'Design of Structure-I', 'ডিজাইন অব স্ট্রাকচার-১', 3, 3, 4, 'CORE'),
      c('28861', 'Advanced Construction', 'অ্যাডভান্সড কনস্ট্রাকশন', 2, 3, 3, 'CORE'),
      c('28863', 'Steel Structures', 'স্টিল স্ট্রাকচারস', 2, 3, 3, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি', 2, 3, 3, 'GENERAL'),
    ],
    7: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('26471', 'Civil Engineering Project', 'সিভিল ইঞ্জিনিয়ারিং প্রজেক্ট', 0, 6, 2, 'PROJECT'),
      c('26472', 'Sanitary Engineering', 'স্যানিটারি ইঞ্জিনিয়ারিং', 2, 3, 3, 'CORE'),
      c('26473', 'Transportation Engineering-II', 'ট্রান্সপোর্টেশন ইঞ্জিনিয়ারিং-২', 2, 3, 3, 'CORE'),
      c('26474', 'Design of Structure-II', 'ডিজাইন অব স্ট্রাকচার-২', 3, 3, 4, 'CORE'),
      c('26475', 'Estimating & Costing-II', 'এস্টিমেটিং অ্যান্ড কস্টিং-২', 2, 3, 3, 'CORE'),
      c('28871', 'Construction Management & Documentation', 'কনস্ট্রাকশন ম্যানেজমেন্ট ও ডকুমেন্টেশন', 2, 0, 2, 'CORE'),
    ],
    8: [
      c('26481', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },

  // =========================================================================
  // 6. MECHANICAL TECHNOLOGY (BTEB Code: 70)
  // =========================================================================
  MECH: {
    1: [
      c('21011', 'Engineering Drawing', 'ইঞ্জিনিয়ারিং ড্রয়িং', 0, 6, 2, 'SCIENCE_MATH'),
      c('25711', 'Bangla-I', 'বাংলা-১', 2, 0, 2, 'GENERAL'),
      c('25712', 'English-I', 'ইংরেজি-১', 2, 0, 2, 'GENERAL'),
      c('25812', 'Physical Education & Life Skills Development', 'শারীরিক শিক্ষা ও জীবন দক্ষতা', 0, 3, 1, 'GENERAL'),
      c('25911', 'Mathematics-I', 'ম্যাথমেটিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('25912', 'Physics-I', 'ফিজিক্স-১', 3, 3, 4, 'SCIENCE_MATH'),
      c('27011', 'Basic Workshop Practice', 'বেসিক ওয়ার্কশপ প্র্যাকটিস', 0, 3, 1, 'CORE'),
      c('27012', 'Machine Shop Practice-I', 'মেশিন শপ প্র্যাকটিস-১', 1, 6, 3, 'CORE'),
    ],
    2: [
      c('25721', 'Bangla-II', 'বাংলা-২', 2, 0, 2, 'GENERAL'),
      c('25722', 'English-II', 'ইংরেজি-২', 2, 0, 2, 'GENERAL'),
      c('25913', 'Chemistry', 'কেমিস্ট্রি', 3, 3, 4, 'SCIENCE_MATH'),
      c('25921', 'Mathematics-II', 'ম্যাথমেটিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('25922', 'Physics-II', 'ফিজিক্স-২', 3, 3, 4, 'SCIENCE_MATH'),
      c('26711', 'Basic Electricity', 'বেসিক ইলেকট্রিসিটি', 3, 3, 4, 'CORE'),
      c('27021', 'Mechanical Engineering Drawing', 'মেকানিক্যাল ইঞ্জিনিয়ারিং ড্রয়িং', 1, 6, 3, 'CORE'),
      c('27022', 'Mechanical Engineering Materials', 'মেকানিক্যাল ইঞ্জিনিয়ারিং ম্যাটেরিয়ালস', 2, 0, 2, 'CORE'),
    ],
    3: [
      c('25811', 'Social Science', 'সোশ্যাল সায়েন্স', 2, 0, 2, 'GENERAL'),
      c('25831', 'Business Communication', 'বিজনেস কমিউনিকেশন', 2, 0, 2, 'GENERAL'),
      c('25931', 'Mathematics-III', 'ম্যাথমেটিক্স-৩', 3, 3, 4, 'SCIENCE_MATH'),
      c('27231', 'RAC Cycles & Components', 'আরএসি সাইকেল ও কম্পোনেন্টস', 2, 3, 3, 'CORE'),
      c('28511', 'Computer Office Application', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', 0, 6, 2, 'GENERAL'),
      c('27031', 'Machine Shop Practice-II', 'মেশিন শপ প্র্যাকটিস-২', 1, 6, 3, 'CORE'),
    ],
    4: [
      c('25841', 'Accounting', 'অ্যাকাউন্টিং (হিসাববিজ্ঞান)', 2, 0, 2, 'GENERAL'),
      c('26811', 'Basic Electronics', 'বেসিক ইলেকট্রনিক্স', 2, 3, 3, 'CORE'),
      c('29041', 'Environmental Studies', 'পরিবেশ পরিচিতি', 2, 3, 3, 'GENERAL'),
      c('27041', 'Engineering Mechanics', 'ইঞ্জিনিয়ারিং মেকানিক্স', 2, 3, 3, 'CORE'),
      c('27131', 'Engineering Thermodynamics', 'ইঞ্জিনিয়ারিং থার্মোডাইনামিক্স', 3, 3, 4, 'CORE'),
      c('27042', 'Machine Shop Practice-III', 'মেশিন শপ প্র্যাকটিস-৩', 1, 6, 3, 'CORE'),
      c('27043', 'Metallurgy', 'মেটালার্জি', 2, 3, 3, 'CORE'),
    ],
    5: [
      c('25852', 'Industrial Management', 'ইন্ডাস্ট্রিয়াল ম্যানেজমেন্ট', 2, 0, 2, 'GENERAL'),
      c('28567', 'Programming in C', 'প্রোগ্রামিং ইন সি', 2, 3, 3, 'CORE'),
      c('27051', 'Fluid Mechanics & Machineries', 'ফ্লুইড মেকানিক্স ও মেশিনারিজ', 3, 3, 4, 'CORE'),
      c('27052', 'Mechanical Estimating & Costing', 'মেকানিক্যাল এস্টিমেটিং ও কস্টিং', 2, 3, 3, 'CORE'),
      c('27053', 'Advanced Welding-I', 'অ্যাডভান্সড ওয়েল্ডিং-১', 2, 6, 4, 'CORE'),
      c('27054', 'Foundry & Pattern Making', 'ফাউন্ড্রি অ্যান্ড প্যাটার্ন মেকিং', 2, 3, 3, 'CORE'),
      c('27055', 'Manufacturing Process', 'ম্যানুফ্যাকচারিং প্রসেস', 2, 3, 3, 'CORE'),
    ],
    6: [
      c('25851', 'Principles of Marketing', 'প্রিন্সিপালস অব মার্কেটিং', 2, 0, 2, 'GENERAL'),
      c('26211', 'Automobile Fundamentals', 'অটোমোবাইল ফান্ডামেন্টালস', 2, 3, 3, 'CORE'),
      c('27061', 'Strength of Materials', 'স্ট্রেংথ অব ম্যাটেরিয়ালস', 3, 3, 4, 'CORE'),
      c('27062', 'Mechanical Measurement & Metrology', 'মেকানিক্যাল মেজারমেন্ট ও মেট্রোলজি', 2, 3, 3, 'CORE'),
      c('27063', 'CAD & CAM', 'ক্যাড অ্যান্ড ক্যাম (CAD & CAM)', 1, 6, 3, 'CORE'),
      c('27064', 'Advanced Welding-II', 'অ্যাডভান্সড ওয়েল্ডিং-২', 2, 3, 3, 'CORE'),
      c('27065', 'Plant Engineering & Maintenance', 'প্ল্যান্ট ইঞ্জিনিয়ারিং ও মেইনটেন্যান্স', 2, 3, 3, 'CORE'),
    ],
    7: [
      c('25853', 'Innovation & Entrepreneurship', 'ইনোভেশন অ্যান্ড এন্টারপ্রেনারশিপ', 2, 0, 2, 'GENERAL'),
      c('29231', 'Mechatronics & PLC', 'মেকাট্রনিক্স অ্যান্ড পিএলসি', 3, 3, 4, 'CORE'),
      c('27071', 'Design of Machine Elements', 'ডিজাইন অব মেশিন এলিমেন্টস', 3, 3, 4, 'CORE'),
      c('27072', 'Tool Design', 'টুল ডিজাইন', 3, 3, 4, 'CORE'),
      c('27073', 'Heat Treatment of Metal', 'হিট ট্রিটমেন্ট অব মেটাল', 2, 3, 3, 'CORE'),
      c('27074', 'Mechanical Engineering Project', 'মেকানিক্যাল ইঞ্জিনিয়ারিং প্রজেক্ট', 0, 6, 2, 'PROJECT'),
      c('27075', 'Production Planning & Control', 'প্রোডাকশন প্ল্যানিং ও কন্ট্রোল', 2, 3, 3, 'CORE'),
    ],
    8: [
      c('27081', 'Industrial Attachment', 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট (বাস্তব প্রশিক্ষণ)', 0, 24, 8, 'PROJECT'),
    ],
  },
};

export function resolveBtebTechKey(deptOrKey?: string | null): BtebTechKey {
  const key = extractDepartmentKey(deptOrKey);
  if (key === 'ET' || key === 'EEE') return 'ET';
  if (key === 'ENT') return 'ENT';
  if (key === 'TCT') return 'TCT';
  if (key === 'CIVIL') return 'CIVIL';
  if (key === 'MECH') return 'MECH';
  return 'CST';
}

export function getBtebTechMeta(deptOrKey?: string | null): BtebTechMeta {
  return BTEB_TECH_CATALOG[resolveBtebTechKey(deptOrKey)];
}

export function getBtebSubjectsFor(
  deptOrKey?: string | null,
  semester?: string | null
): BtebSubjectItem[] {
  const rawKey = extractDepartmentKey(deptOrKey);
  const semClean = normalizeDigits(semester || '').trim().toLowerCase();
  const isAllSem = !semClean || semClean === 'all' || semClean.includes('সকল');
  const semNum = isAllSem ? null : Number(semClean.match(/([1-8])/)?.[1] || 0) || null;

  // For Non-Tech department, aggregate shared General + Science/Math courses cleanly
  if (rawKey === 'NON_TECH') {
    const seen = new Set<string>();
    const list: BtebSubjectItem[] = [];
    const targetSemesters = semNum ? [semNum] : [1, 2, 3, 4, 5, 6, 7, 8];
    for (const techKey of Object.keys(BTEB_CURRICULUM_2022) as BtebTechKey[]) {
      const meta = BTEB_TECH_CATALOG[techKey];
      for (const sNum of targetSemesters) {
        const items = BTEB_CURRICULUM_2022[techKey][sNum] || [];
        for (const item of items) {
          if (item.category !== 'GENERAL' && item.category !== 'SCIENCE_MATH') continue;
          const dedupeKey = `${sNum}-${item.code}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          list.push({
            ...item,
            id: `bteb-2022-nontech-${sNum}-${item.code}`,
            techKey: 'CST',
            techCode: 'NON-TECH',
            techName: 'Non-Tech (Related Science & Humanities)',
            techNameBn: 'নন-টেক ডিপার্টমেন্ট',
            semester: SEMESTER_OPTIONS[sNum - 1],
            semesterNumber: sNum,
          });
        }
      }
      void meta;
    }
    return list;
  }

  const techKey = resolveBtebTechKey(deptOrKey);
  const meta = BTEB_TECH_CATALOG[techKey];
  const semMap = BTEB_CURRICULUM_2022[techKey] || {};
  const targetSemesters = semNum ? [semNum] : [1, 2, 3, 4, 5, 6, 7, 8];

  const results: BtebSubjectItem[] = [];
  for (const sNum of targetSemesters) {
    const semLabel = SEMESTER_OPTIONS[sNum - 1] || `${sNum}th Semester`;
    const items = semMap[sNum] || [];
    for (const entry of items) {
      results.push({
        ...entry,
        id: `bteb-2022-${techKey.toLowerCase()}-${sNum}-${entry.code}`,
        techKey,
        techCode: meta.btebCode,
        techName: meta.name,
        techNameBn: meta.nameBn,
        semester: semLabel,
        semesterNumber: sNum,
      });
    }
  }
  return results;
}

export function findBtebSubjectByCode(
  code?: string | null,
  deptOrKey?: string | null
): BtebSubjectItem | null {
  const cleanCode = normalizeDigits(code || '').trim();
  if (!cleanCode) return null;

  if (deptOrKey) {
    const inTech = getBtebSubjectsFor(deptOrKey, 'ALL').find((s) => s.code === cleanCode);
    if (inTech) return inTech;
  }

  for (const techKey of Object.keys(BTEB_CURRICULUM_2022) as BtebTechKey[]) {
    const match = getBtebSubjectsFor(techKey, 'ALL').find((s) => s.code === cleanCode);
    if (match) return match;
  }
  return null;
}

export function getAllBtebSubjectsAsCampusSubjects(departments?: Department[]): Subject[] {
  const deptNameByKey = new Map<string, string>();
  for (const d of departments || []) {
    const k = extractDepartmentKey(d.code || d.name);
    if (k && d.name) deptNameByKey.set(k, d.name);
  }

  const all: Subject[] = [];
  for (const techKey of Object.keys(BTEB_CURRICULUM_2022) as BtebTechKey[]) {
    const meta = BTEB_TECH_CATALOG[techKey];
    const deptLabel = deptNameByKey.get(techKey) || meta.nameBn;
    const entries = getBtebSubjectsFor(techKey, 'ALL');
    for (const item of entries) {
      all.push({
        id: item.id,
        code: item.code,
        name: item.name,
        department: deptLabel,
        semester: normalizeSemesterLabel(item.semester),
        credits: item.credits,
        teacherName: '',
        teacherId: '',
      });
    }
  }
  return all;
}
