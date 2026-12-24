import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DENIAL_REASONS, type Stage } from "@/lib/store";

export type Lang = "en" | "hi";

const KEY = "kmclu_lang";

type Dict = Record<string, string>;

const en: Dict = {
  // brand / common
  "brand.kmclu": "KMCLU",
  "brand.portal": "Document Request Portal",
  "brand.examCell": "KMCLU Examination Cell",
  "nav.staff": "Staff",
  "nav.home": "Home",
  "nav.back": "← Back",
  "common.switchLang": "हिन्दी",
  "common.refresh": "Refresh",
  "common.cancel": "Cancel",
  "common.review": "Review",
  "common.approve": "Approve & forward",
  "common.deny": "Deny with reason",
  "common.stage": "Stage",
  "common.reset": "Reset demo data",

  // home
  "home.title": "Request your certificates & documents",
  "home.intro":
    "Submit your details and your request will be verified by each department before your degree is issued. You can track the status anytime using your enrollment number and date of birth.",
  "home.new.title": "New request",
  "home.new.desc":
    "Enter your enrollment number, roll number, date of birth and course to start the verification process.",
  "home.track.title": "Track existing request",
  "home.track.desc":
    "Check which department is currently reviewing your request, or see the reason it was denied.",
  "home.flow.heading": "Verification flow",

  // request form
  "request.title": "New document request",
  "request.intro":
    "Choose the service you need, fill in your details exactly as on your student records and attach the required documents. The route shown below is where your request will travel.",
  "request.field.fullName": "Full name",
  "request.field.enrollmentNo": "Enrollment number",
  "request.field.rollNo": "Roll number",
  "request.field.dob": "Date of birth",
  "request.field.course": "Course / Programme",
  "request.field.coursePlaceholder": "Select your course…",
  "request.field.email": "Email (optional)",
  "request.field.phone": "Phone (optional)",
  "request.submit": "Submit request",
  "request.err.required": "Please fill all required fields.",
  "request.err.duplicate": "A request with these details is already in progress.",

  // track
  "track.title": "Track your request",
  "track.field.enrollmentNo": "Enrollment number",
  "track.field.rollNo": "Roll number",
  "track.field.dob": "Date of birth",
  "track.check": "Check status",
  "track.err.notFound": "No request found with these details.",
  "track.applicant": "Applicant",
  "track.enrollment": "Enrollment",
  "track.roll": "Roll",
  "track.deniedAt": "Denied at {stage}",
  "track.visitOffice": "Please visit the {stage} office to resolve the issue.",
  "track.ready": "Your degree is ready.",
  "track.download": "Download degree certificate",
  "track.stages": "Verification stages",
  "track.activity": "Activity",
  "track.pay.title": "Fee payment pending",
  "track.pay.desc": "Departmental verification is complete. Pay the service fee to continue to Finance.",
  "track.pay.button": "Pay now",
  "track.pay.mark": "I have paid",
  "track.pay.note": "Test mode — the payment gateway link is a placeholder.",
  "track.state.approved": "Approved",
  "track.state.current": "In review",
  "track.state.pending": "Pending",
  "track.state.denied": "Denied",
  "track.status.pending": "PENDING",
  "track.status.approved": "APPROVED",
  "track.status.denied": "DENIED",
  "track.action.approved": "approved",
  "track.action.denied": "denied",

  // staff
  "staff.brand": "KMCLU Staff",
  "staff.selectDept": "Select your department",
  "staff.pickDept.title": "Pick your department",
  "staff.pickDept.desc": "Open this page in different tabs to act as different departments.",
  "staff.pickHodDept.title": "Which department do you head?",
  "staff.pickHodDept.desc": "You will only see requests from students of this department.",
  "staff.switchRole": "Switch role",
  "staff.pending": "Pending verifications",
  "staff.none": "No requests waiting for you right now.",
  "staff.denialLabel": "Denial reason (required only if denying)",
  "staff.denialPlaceholder": "Select a reason…",
  "staff.err.pickReason": "Please select a denial reason.",
  "staff.err.uploadCert": "Please upload the signed degree certificate before approving.",
  "staff.err.generate": "Could not generate the certificate. Please check the fields.",
  "staff.cert.title": "Certificate details",
  "staff.cert.hint": "These values are printed on the certificate. Leave the upload empty and the portal generates it with your signature and a digital signature.",
  "staff.cert.generate": "Generate & approve",
  "staff.cert.serial_no": "Serial / dispatch no.",
  "staff.cert.issue_date": "Date of issue",
  "staff.cert.father_name": "Father's name",
  "staff.cert.semester": "Semester",
  "staff.cert.session": "Session (e.g. 2023-24)",
  "staff.cert.division": "Division",
  "staff.cert.academic_year": "Academic year",
  "staff.cert.fee_amount": "Fee deposited (Rs.)",
  "staff.uploadLabel": "Optional upload — overrides the generated certificate",
  "staff.uploadHint": "This file will be available to the student for download once approved.",
  "staff.hodOf": "HOD — {dept}",

  // staff / admin login
  "auth.title": "Staff sign in",
  "auth.desc": "Use the email and password issued to you by the administration.",
  "auth.email": "Email",
  "auth.password": "Password",
  "auth.signIn": "Sign in",
  "auth.signOut": "Sign out",
  "auth.adminPanel": "Admin panel",
  "auth.signedInAs": "Signed in as {name}",


  // stage labels
  "stage.hod": "Head of Department",
  "stage.library": "Library",
  "stage.proctor": "Proctor Office",
  "stage.payment": "Fee Payment",
  "stage.finance": "Finance",
  "stage.coe": "Controller of Examination",
  "stage.done": "Completed",

  // departments
  "dept.cse": "Computer Science & Engineering",
  "dept.ece": "Electronics & Communication",
  "dept.me": "Mechanical Engineering",
  "dept.ce": "Civil Engineering",
  "dept.ba": "Business Administration",
  "dept.sci": "Sciences",
  "dept.hum": "Humanities",

  // courses
  "course.btech-cse": "B.Tech — Computer Science",
  "course.btech-ece": "B.Tech — Electronics & Comm.",
  "course.btech-me": "B.Tech — Mechanical",
  "course.btech-ce": "B.Tech — Civil",
  "course.mba": "MBA",
  "course.bba": "BBA",
  "course.bsc-phy": "B.Sc — Physics",
  "course.bsc-math": "B.Sc — Mathematics",
  "course.ba-eng": "B.A — English",

  // denial reasons
  "reason.hod.0": "Student records incomplete in department",
  "reason.hod.1": "Pending internal marks not submitted",
  "reason.hod.2": "Course completion not verified by department",
  "reason.hod.3": "Mismatch in enrollment details",
  "reason.library.0": "Library books not returned",
  "reason.library.1": "Outstanding library fine pending",
  "reason.library.2": "Library no-dues form not submitted",
  "reason.proctor.0": "Disciplinary case pending",
  "reason.proctor.1": "Hostel no-dues not cleared",
  "reason.proctor.2": "Identity card not surrendered",
  "reason.finance.0": "Tuition fee balance pending",
  "reason.finance.1": "Examination fee not paid",
  "reason.finance.2": "Service fee not paid",
  "reason.hostel.0": "Hostel room not vacated",
  "reason.hostel.1": "Hostel dues pending",
  "reason.hostel.2": "Hostel property damage charges pending",
  "reason.coe.0": "Examination records incomplete",
  "reason.coe.1": "Grade sheet discrepancy — visit COE office",
  "reason.coe.2": "Result withheld pending re-evaluation",
  "reason.coe.3": "Submitted documents unclear or incomplete",

  // stages (added)
  "stage.hostel": "Hostel",

  // services
  "home.services.heading": "Available services",
  "home.hostelNote": "* Hostel clearance is added only if you were a hostel resident.",
  "home.services.desc": "Choose the certificate or correction you need. Each service has its own fee and verification route.",
  "home.group.certificates": "Certificates",
  "home.group.corrections": "Corrections & duplicates",
  "common.fee": "Fee",
  "common.free": "Free",
  "common.perSemester": "per semester",
  "common.route": "Route",
  "common.docsRequired": "Documents required",
  "common.noDocs": "No documents required",
  "common.apply": "Apply",

  "service.degree": "Degree Certificate",
  "service.transfer_certificate": "Transfer Certificate (Migration)",
  "service.character_certificate": "Character Certificate",
  "service.transcript": "Transcript",
  "service.bonafide": "Bonafide Certificate",
  "service.provisional_degree": "Provisional Degree",
  "service.diploma_certificate": "Diploma Certificate",
  "service.medium_certificate": "Medium Certificate",
  "service.marksheet_correction": "Marksheet Correction",
  "service.degree_correction": "Degree Name Correction",
  "service.duplicate_marksheet": "Duplicate Marksheet",
  "service.duplicate_degree": "Duplicate Degree",

  "doc.passport_photo": "Passport size photograph",
  "doc.fee_receipt": "Latest fee receipt",
  "doc.marksheets_all": "All semester marksheets",
  "doc.final_sem_marksheet": "Final semester marksheet",
  "doc.highschool_marksheet": "High school marksheet",
  "doc.intermediate_marksheet": "Intermediate marksheet",
  "doc.marksheet_to_correct": "Marksheet to be corrected",
  "doc.degree_copy": "Copy of degree",
  "doc.fir_copy": "F.I.R. copy",
  "doc.affidavit": "Affidavit",
  "doc.application": "Written application",

  // request form (services)
  "request.field.service": "Service requested",
  "request.field.servicePlaceholder": "Select a service…",
  "request.field.hostel": "I am / was a hostel resident (adds hostel clearance)",
  "request.field.semesters": "Number of semesters to correct",
  "request.docs.heading": "Required documents",
  "request.docs.hint": "Attach a scan or photo (PDF, JPG or PNG) of each document.",
  "request.err.docs": "Please attach all required documents.",
  "request.payable": "Payable fee",

  // track (services)
  "track.service": "Service",
  "track.fee": "Fee",
  "track.docs": "Submitted documents",
  "track.selectRequest": "Your requests",
  "track.ready.generic": "Your document is ready.",
  "track.download.generic": "Download document",
};

const hi: Dict = {
  "brand.kmclu": "केएमसीएलयू",
  "brand.portal": "दस्तावेज़ अनुरोध पोर्टल",
  "brand.examCell": "केएमसीएलयू परीक्षा प्रकोष्ठ",
  "nav.staff": "कर्मचारी",
  "nav.home": "होम",
  "nav.back": "← वापस",
  "common.switchLang": "English",
  "common.refresh": "ताज़ा करें",
  "common.cancel": "रद्द करें",
  "common.review": "समीक्षा करें",
  "common.approve": "स्वीकृत करें और आगे भेजें",
  "common.deny": "कारण सहित अस्वीकार करें",
  "common.stage": "चरण",
  "common.reset": "डेमो डेटा रीसेट करें",

  "home.title": "अपने प्रमाणपत्र एवं दस्तावेज़ के लिए अनुरोध करें",
  "home.intro":
    "अपनी जानकारी जमा करें। आपकी डिग्री जारी होने से पहले प्रत्येक विभाग द्वारा आपके अनुरोध का सत्यापन किया जाएगा। आप अपने नामांकन नंबर और जन्मतिथि से कभी भी स्थिति देख सकते हैं।",
  "home.new.title": "नया अनुरोध",
  "home.new.desc":
    "सत्यापन प्रक्रिया शुरू करने के लिए अपना नामांकन नंबर, रोल नंबर, जन्मतिथि और पाठ्यक्रम दर्ज करें।",
  "home.track.title": "मौजूदा अनुरोध ट्रैक करें",
  "home.track.desc":
    "देखें कि कौन सा विभाग अभी आपके अनुरोध की समीक्षा कर रहा है, या अस्वीकृति का कारण देखें।",
  "home.flow.heading": "सत्यापन प्रक्रिया",

  "request.title": "नया दस्तावेज़ अनुरोध",
  "request.intro":
    "आवश्यक सेवा चुनें, अपना विवरण छात्र रिकॉर्ड के अनुसार भरें और आवश्यक दस्तावेज़ संलग्न करें। नीचे दिखाया गया मार्ग आपके अनुरोध की यात्रा दर्शाता है।",
  "request.field.fullName": "पूरा नाम",
  "request.field.enrollmentNo": "नामांकन संख्या",
  "request.field.rollNo": "रोल नंबर",
  "request.field.dob": "जन्म तिथि",
  "request.field.course": "पाठ्यक्रम",
  "request.field.coursePlaceholder": "अपना पाठ्यक्रम चुनें…",
  "request.field.email": "ईमेल (वैकल्पिक)",
  "request.field.phone": "फ़ोन (वैकल्पिक)",
  "request.submit": "अनुरोध जमा करें",
  "request.err.required": "कृपया सभी आवश्यक फ़ील्ड भरें।",
  "request.err.duplicate": "इन विवरणों के साथ एक अनुरोध पहले से प्रगति में है।",

  "track.title": "अपना अनुरोध ट्रैक करें",
  "track.field.enrollmentNo": "नामांकन संख्या",
  "track.field.rollNo": "रोल नंबर",
  "track.field.dob": "जन्म तिथि",
  "track.check": "स्थिति देखें",
  "track.err.notFound": "इन विवरणों के साथ कोई अनुरोध नहीं मिला।",
  "track.applicant": "आवेदक",
  "track.enrollment": "नामांकन",
  "track.roll": "रोल",
  "track.deniedAt": "{stage} पर अस्वीकृत",
  "track.visitOffice": "समस्या हल करने के लिए कृपया {stage} कार्यालय जाएँ।",
  "track.ready": "आपकी डिग्री तैयार है।",
  "track.download": "डिग्री प्रमाणपत्र डाउनलोड करें",
  "track.stages": "सत्यापन चरण",
  "track.activity": "गतिविधि",
  "track.pay.title": "शुल्क भुगतान लंबित",
  "track.pay.desc": "विभागीय सत्यापन पूर्ण हो गया है। आगे बढ़ने के लिए सेवा शुल्क का भुगतान करें।",
  "track.pay.button": "अब भुगतान करें",
  "track.pay.mark": "मैंने भुगतान कर दिया है",
  "track.pay.note": "परीक्षण मोड — भुगतान गेटवे लिंक अस्थायी है।",
  "track.state.approved": "स्वीकृत",
  "track.state.current": "समीक्षा में",
  "track.state.pending": "लंबित",
  "track.state.denied": "अस्वीकृत",
  "track.status.pending": "लंबित",
  "track.status.approved": "स्वीकृत",
  "track.status.denied": "अस्वीकृत",
  "track.action.approved": "स्वीकृत",
  "track.action.denied": "अस्वीकृत",

  "staff.brand": "केएमसीएलयू कर्मचारी",
  "staff.selectDept": "अपना विभाग चुनें",
  "staff.pickDept.title": "अपना विभाग चुनें",
  "staff.pickDept.desc": "विभिन्न विभागों के रूप में कार्य करने के लिए इस पृष्ठ को अलग-अलग टैब में खोलें।",
  "staff.pickHodDept.title": "आप किस विभाग के प्रमुख हैं?",
  "staff.pickHodDept.desc": "आप केवल इस विभाग के छात्रों के अनुरोध देखेंगे।",
  "staff.switchRole": "भूमिका बदलें",
  "staff.pending": "लंबित सत्यापन",
  "staff.none": "अभी आपके लिए कोई अनुरोध प्रतीक्षारत नहीं है।",
  "staff.denialLabel": "अस्वीकृति कारण (केवल अस्वीकार करने पर आवश्यक)",
  "staff.denialPlaceholder": "कारण चुनें…",
  "staff.err.pickReason": "कृपया एक अस्वीकृति कारण चुनें।",
  "staff.err.uploadCert": "कृपया स्वीकृत करने से पहले हस्ताक्षरित डिग्री प्रमाणपत्र अपलोड करें।",
  "staff.err.generate": "प्रमाणपत्र नहीं बन सका। कृपया फ़ील्ड जाँचें।",
  "staff.cert.title": "प्रमाणपत्र विवरण",
  "staff.cert.hint": "ये मान प्रमाणपत्र पर छपेंगे। अपलोड खाली छोड़ें, पोर्टल आपके हस्ताक्षर और डिजिटल हस्ताक्षर के साथ इसे बनाएगा।",
  "staff.cert.generate": "बनाएँ और स्वीकृत करें",
  "staff.cert.serial_no": "क्रम / प्रेषण संख्या",
  "staff.cert.issue_date": "जारी करने की तिथि",
  "staff.cert.father_name": "पिता का नाम",
  "staff.cert.semester": "सेमेस्टर",
  "staff.cert.session": "सत्र (जैसे 2023-24)",
  "staff.cert.division": "श्रेणी",
  "staff.cert.academic_year": "शैक्षणिक वर्ष",
  "staff.cert.fee_amount": "जमा शुल्क (रु.)",
  "staff.uploadLabel": "वैकल्पिक अपलोड — बने प्रमाणपत्र को बदल देगा",
  "staff.uploadHint": "स्वीकृत होने के बाद यह फ़ाइल छात्र को डाउनलोड के लिए उपलब्ध होगी।",
  "staff.hodOf": "विभागाध्यक्ष — {dept}",

  "auth.title": "कर्मचारी साइन इन",
  "auth.desc": "प्रशासन द्वारा आपको दिए गए ईमेल और पासवर्ड का उपयोग करें।",
  "auth.email": "ईमेल",
  "auth.password": "पासवर्ड",
  "auth.signIn": "साइन इन करें",
  "auth.signOut": "साइन आउट",
  "auth.adminPanel": "एडमिन पैनल",
  "auth.signedInAs": "{name} के रूप में साइन इन",


  "stage.hod": "विभागाध्यक्ष",
  "stage.library": "पुस्तकालय",
  "stage.proctor": "प्रॉक्टर कार्यालय",
  "stage.payment": "शुल्क भुगतान",
  "stage.finance": "वित्त",
  "stage.coe": "परीक्षा नियंत्रक",
  "stage.done": "पूर्ण",

  "dept.cse": "कंप्यूटर विज्ञान एवं अभियांत्रिकी",
  "dept.ece": "इलेक्ट्रॉनिक्स एवं संचार",
  "dept.me": "यांत्रिक अभियांत्रिकी",
  "dept.ce": "सिविल अभियांत्रिकी",
  "dept.ba": "व्यवसाय प्रशासन",
  "dept.sci": "विज्ञान",
  "dept.hum": "मानविकी",

  "course.btech-cse": "बी.टेक — कंप्यूटर विज्ञान",
  "course.btech-ece": "बी.टेक — इलेक्ट्रॉनिक्स एवं संचार",
  "course.btech-me": "बी.टेक — यांत्रिक",
  "course.btech-ce": "बी.टेक — सिविल",
  "course.mba": "एमबीए",
  "course.bba": "बीबीए",
  "course.bsc-phy": "बी.एससी — भौतिकी",
  "course.bsc-math": "बी.एससी — गणित",
  "course.ba-eng": "बी.ए — अंग्रेज़ी",

  "reason.hod.0": "विभाग में छात्र रिकॉर्ड अधूरे हैं",
  "reason.hod.1": "आंतरिक अंक जमा नहीं किए गए",
  "reason.hod.2": "विभाग द्वारा पाठ्यक्रम पूर्णता सत्यापित नहीं",
  "reason.hod.3": "नामांकन विवरण में असंगति",
  "reason.library.0": "पुस्तकालय की पुस्तकें वापस नहीं की गईं",
  "reason.library.1": "पुस्तकालय का बकाया जुर्माना शेष है",
  "reason.library.2": "पुस्तकालय अदेय प्रमाणपत्र जमा नहीं किया",
  "reason.proctor.0": "अनुशासनात्मक मामला लंबित",
  "reason.proctor.1": "हॉस्टल अदेय प्रमाणपत्र नहीं मिला",
  "reason.proctor.2": "पहचान पत्र जमा नहीं किया गया",
  "reason.finance.0": "ट्यूशन फीस शेष है",
  "reason.finance.1": "परीक्षा शुल्क का भुगतान नहीं किया गया",
  "reason.finance.2": "सेवा शुल्क का भुगतान नहीं किया गया",
  "reason.hostel.0": "हॉस्टल कक्ष खाली नहीं किया गया",
  "reason.hostel.1": "हॉस्टल का बकाया शेष है",
  "reason.hostel.2": "हॉस्टल संपत्ति क्षति शुल्क शेष है",
  "reason.coe.0": "परीक्षा रिकॉर्ड अधूरे हैं",
  "reason.coe.1": "ग्रेड शीट में असंगति — सीओई कार्यालय जाएँ",
  "reason.coe.2": "पुनर्मूल्यांकन के लिए परिणाम रोका गया",
  "reason.coe.3": "जमा किए गए दस्तावेज़ अस्पष्ट या अपूर्ण हैं",

  "stage.hostel": "हॉस्टल",

  "home.services.heading": "उपलब्ध सेवाएँ",
  "home.hostelNote": "* हॉस्टल अनापत्ति केवल हॉस्टल निवासियों के लिए जोड़ी जाती है।",
  "home.services.desc": "आपको जो प्रमाणपत्र या सुधार चाहिए उसे चुनें। प्रत्येक सेवा का अपना शुल्क और सत्यापन मार्ग है।",
  "home.group.certificates": "प्रमाणपत्र",
  "home.group.corrections": "सुधार एवं द्वितीय प्रति",
  "common.fee": "शुल्क",
  "common.free": "निःशुल्क",
  "common.perSemester": "प्रति सेमेस्टर",
  "common.route": "मार्ग",
  "common.docsRequired": "आवश्यक दस्तावेज़",
  "common.noDocs": "कोई दस्तावेज़ आवश्यक नहीं",
  "common.apply": "आवेदन करें",

  "service.degree": "डिग्री प्रमाणपत्र",
  "service.transfer_certificate": "स्थानांतरण प्रमाणपत्र (माइग्रेशन)",
  "service.character_certificate": "चरित्र प्रमाणपत्र",
  "service.transcript": "ट्रांसक्रिप्ट",
  "service.bonafide": "बोनाफाइड प्रमाणपत्र",
  "service.provisional_degree": "प्रोविज़नल डिग्री",
  "service.diploma_certificate": "डिप्लोमा प्रमाणपत्र",
  "service.medium_certificate": "माध्यम प्रमाणपत्र",
  "service.marksheet_correction": "अंकपत्र सुधार",
  "service.degree_correction": "डिग्री नाम सुधार",
  "service.duplicate_marksheet": "द्वितीय प्रति अंकपत्र",
  "service.duplicate_degree": "द्वितीय प्रति डिग्री",

  "doc.passport_photo": "पासपोर्ट साइज़ फोटो",
  "doc.fee_receipt": "नवीनतम शुल्क रसीद",
  "doc.marksheets_all": "सभी सेमेस्टर के अंकपत्र",
  "doc.final_sem_marksheet": "अंतिम सेमेस्टर का अंकपत्र",
  "doc.highschool_marksheet": "हाईस्कूल अंकपत्र",
  "doc.intermediate_marksheet": "इंटरमीडिएट अंकपत्र",
  "doc.marksheet_to_correct": "सुधार हेतु अंकपत्र",
  "doc.degree_copy": "डिग्री की प्रति",
  "doc.fir_copy": "एफ.आई.आर. प्रति",
  "doc.affidavit": "शपथ पत्र",
  "doc.application": "लिखित आवेदन",

  "request.field.service": "अनुरोधित सेवा",
  "request.field.servicePlaceholder": "सेवा चुनें…",
  "request.field.hostel": "मैं हॉस्टल निवासी हूँ / था (हॉस्टल अनापत्ति जोड़ें)",
  "request.field.semesters": "सुधार हेतु सेमेस्टर की संख्या",
  "request.docs.heading": "आवश्यक दस्तावेज़",
  "request.docs.hint": "प्रत्येक दस्तावेज़ की स्कैन प्रति या फ़ोटो (PDF, JPG या PNG) संलग्न करें।",
  "request.err.docs": "कृपया सभी आवश्यक दस्तावेज़ संलग्न करें।",
  "request.payable": "देय शुल्क",

  "track.service": "सेवा",
  "track.fee": "शुल्क",
  "track.docs": "जमा किए गए दस्तावेज़",
  "track.selectRequest": "आपके अनुरोध",
  "track.ready.generic": "आपका दस्तावेज़ तैयार है।",
  "track.download.generic": "दस्तावेज़ डाउनलोड करें",
};

const DICTS: Record<Lang, Dict> = { en, hi };

// Map English strings that get stored in data (denial reasons, stored labels)
// to translation keys so we can display them in either language.
export const REASON_KEY_BY_EN: Record<string, string> = {};
(Object.keys(DENIAL_REASONS) as Stage[]).forEach((stage) => {
  DENIAL_REASONS[stage].forEach((_reason: string, i: number) => {
    const key = `reason.${stage}.${i}`;
    if (en[key]) REASON_KEY_BY_EN[en[key]] = key;
  });
});

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string>) => string;
};

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = (typeof window !== "undefined" && localStorage.getItem(KEY)) as Lang | null;
    if (saved === "en" || saved === "hi") setLangState(saved);
  }, []);

  // Screen readers pick pronunciation from <html lang>; keep it in step with the toggle (GIGW / WCAG 3.1.1).
  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = lang === "hi" ? "hi" : "en";
  }, [lang]);

  function setLang(l: Lang) {
    setLangState(l);
    if (typeof window !== "undefined") localStorage.setItem(KEY, l);
  }

  function t(key: string, vars?: Record<string, string>) {
    const dict = DICTS[lang];
    let s = dict[key] ?? en[key] ?? key;
    if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
    return s;
  }

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n must be used inside I18nProvider");
  return c;
}

export function useT() {
  return useI18n().t;
}

// Helper: translate a stored English denial reason.
export function tReason(t: (k: string) => string, en: string | null | undefined) {
  if (!en) return "";
  const key = REASON_KEY_BY_EN[en];
  return key ? t(key) : en;
}

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <button
      onClick={() => setLang(lang === "en" ? "hi" : "en")}
      className={`rounded-md border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:bg-accent ${className}`}
      aria-label="Toggle language"
    >
      {t("common.switchLang")}
    </button>
  );
}
