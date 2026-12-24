// Content for the GIGW-mandated pages. Text inside [square brackets] must be
// filled in / confirmed by the university (names, phone numbers, dates)
// before go-live. Keep English and Hindi in step when editing.

export type PolicyKey =
  | "terms"
  | "privacy"
  | "copyright"
  | "hyperlinking"
  | "disclaimer"
  | "accessibility"
  | "grievance"
  | "archival"
  | "help"
  | "contact"
  | "screen-reader";

type Section = { h?: string; p?: string[]; list?: string[] };
type Page = { title: string; sections: Section[] };

export const POLICIES: Record<PolicyKey, { en: Page; hi: Page }> = {
  terms: {
    en: {
      title: "Terms & Conditions",
      sections: [
        {
          p: [
            "This portal is designed, developed and maintained for Khwaja Moinuddin Chishti Language University (KMCLU), Lucknow, a State University of the Government of Uttar Pradesh.",
            "Though all efforts have been made to ensure the accuracy of the content on this portal, it should not be construed as a statement of law or used for any legal purposes. In case of any ambiguity or doubt, users are advised to verify with the Controller of Examination office and/or other source(s) and obtain appropriate professional advice.",
            "Under no circumstances will the University be liable for any expense, loss or damage including, without limitation, indirect or consequential loss or damage, or any expense, loss or damage whatsoever arising from use, or loss of use, of data, arising out of or in connection with the use of this portal.",
            "Information submitted through the portal must be true and complete. Submitting false information or documents may lead to rejection of the application and action under university rules and applicable law.",
            "Fees paid are governed by the university's fee and refund rules. [KMCLU to insert: refund policy summary and link.]",
            "These terms and conditions shall be governed by and construed in accordance with the laws of India. Any dispute arising under these terms shall be subject to the jurisdiction of the courts at Lucknow, Uttar Pradesh.",
          ],
        },
      ],
    },
    hi: {
      title: "नियम एवं शर्तें",
      sections: [
        {
          p: [
            "यह पोर्टल ख्वाजा मुईनुद्दीन चिश्ती भाषा विश्वविद्यालय (KMCLU), लखनऊ, उत्तर प्रदेश सरकार के एक राज्य विश्वविद्यालय, के लिए विकसित एवं अनुरक्षित है।",
            "यद्यपि इस पोर्टल की सामग्री की शुद्धता सुनिश्चित करने का हर संभव प्रयास किया गया है, इसे विधि का कथन नहीं माना जाए और न ही किसी विधिक प्रयोजन के लिए उपयोग किया जाए। किसी संदेह की स्थिति में परीक्षा नियंत्रक कार्यालय से पुष्टि करें।",
            "इस पोर्टल के उपयोग से उत्पन्न किसी भी व्यय, हानि या क्षति के लिए विश्वविद्यालय उत्तरदायी नहीं होगा।",
            "पोर्टल पर दी गई जानकारी सत्य एवं पूर्ण होनी चाहिए। गलत जानकारी या दस्तावेज़ देने पर आवेदन निरस्त किया जा सकता है तथा विश्वविद्यालय नियमों एवं विधि के अनुसार कार्रवाई की जा सकती है।",
            "भुगतान किया गया शुल्क विश्वविद्यालय के शुल्क एवं वापसी नियमों के अधीन है। [KMCLU द्वारा भरा जाए: शुल्क वापसी नीति का सार एवं लिंक।]",
            "ये नियम एवं शर्तें भारत के कानूनों द्वारा शासित होंगी तथा किसी भी विवाद पर लखनऊ, उत्तर प्रदेश के न्यायालयों का क्षेत्राधिकार होगा।",
          ],
        },
      ],
    },
  },

  privacy: {
    en: {
      title: "Privacy Policy",
      sections: [
        {
          p: [
            "This policy explains what personal data the KMCLU portal collects, why, how long it is kept and how you can contact us, in line with the Digital Personal Data Protection Act, 2023.",
          ],
        },
        {
          h: "What we collect",
          list: [
            "Details you enter: name, enrollment and roll number, date of birth, course, email, mobile number.",
            "Documents you upload for your application (photographs, marksheets, receipts).",
            "Payment records from the payment gateway (order ID, amount, transaction reference). We never see or store your card, UPI PIN or bank login.",
            "Technical logs: IP address, browser type and the time of each action, kept for security and audit.",
          ],
        },
        {
          h: "Why we use it",
          list: [
            "To verify your identity against university records and process your application.",
            "To issue certificates, receipts and answer-sheet copies, and to send you status updates.",
            "To keep a tamper-evident audit trail as required for government audits.",
          ],
        },
        {
          h: "Sharing",
          p: [
            "Your data is shared only with the university departments that process your application, the payment gateway (for payment only) and authorities where the law requires it. It is not sold or used for advertising.",
          ],
        },
        {
          h: "Storage and retention",
          p: [
            "Data is stored on servers located in India. Application records and audit logs are kept for [KMCLU to confirm: e.g. 7 years] as per university record-retention rules, then deleted or archived.",
            "This portal does not use advertising or tracking cookies. It uses only essential cookies for signing in and for security (CSRF protection), and stores your language and accessibility choices in your browser.",
          ],
        },
        {
          h: "Your rights and contact",
          p: [
            "You may ask to see or correct your data, or raise a concern, by writing to the Grievance Officer listed on the Grievance Redressal page: [Name, designation], [email], [phone].",
          ],
        },
      ],
    },
    hi: {
      title: "गोपनीयता नीति",
      sections: [
        { p: ["यह नीति बताती है कि KMCLU पोर्टल कौन-सा व्यक्तिगत डेटा एकत्र करता है, क्यों, कितने समय तक रखता है, और आप हमसे कैसे संपर्क कर सकते हैं — डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023 के अनुरूप।"] },
        {
          h: "हम क्या एकत्र करते हैं",
          list: [
            "आपके द्वारा दर्ज विवरण: नाम, नामांकन एवं अनुक्रमांक, जन्म तिथि, पाठ्यक्रम, ईमेल, मोबाइल नंबर।",
            "आवेदन हेतु अपलोड किए गए दस्तावेज़।",
            "भुगतान गेटवे से भुगतान विवरण (ऑर्डर आईडी, राशि, लेन-देन संदर्भ)। हम आपका कार्ड, UPI पिन या बैंक लॉगिन न देखते हैं, न संग्रहीत करते हैं।",
            "तकनीकी लॉग: IP पता, ब्राउज़र प्रकार एवं प्रत्येक कार्रवाई का समय — सुरक्षा एवं लेखा-परीक्षा हेतु।",
          ],
        },
        { h: "उपयोग का उद्देश्य", list: ["विश्वविद्यालय अभिलेखों से आपकी पहचान सत्यापित करना एवं आवेदन पर कार्रवाई करना।", "प्रमाणपत्र, रसीद एवं उत्तर पुस्तिका की प्रति जारी करना तथा स्थिति की सूचना देना।", "सरकारी लेखा-परीक्षा हेतु छेड़छाड़-रोधी ऑडिट रिकॉर्ड रखना।"] },
        { h: "साझाकरण", p: ["आपका डेटा केवल संबंधित विश्वविद्यालय विभागों, भुगतान गेटवे (केवल भुगतान हेतु) एवं विधि द्वारा अपेक्षित प्राधिकारियों के साथ साझा किया जाता है। इसे बेचा या विज्ञापन हेतु उपयोग नहीं किया जाता।"] },
        { h: "संग्रहण एवं अवधि", p: ["डेटा भारत स्थित सर्वरों पर संग्रहीत है। आवेदन अभिलेख एवं ऑडिट लॉग [KMCLU पुष्टि करे: जैसे 7 वर्ष] तक रखे जाते हैं।", "यह पोर्टल विज्ञापन या ट्रैकिंग कुकीज़ का उपयोग नहीं करता; केवल साइन-इन एवं सुरक्षा हेतु आवश्यक कुकीज़ का उपयोग होता है।"] },
        { h: "आपके अधिकार एवं संपर्क", p: ["अपना डेटा देखने, सुधारने या शिकायत हेतु शिकायत निवारण पृष्ठ पर दिए अधिकारी से संपर्क करें: [नाम, पदनाम], [ईमेल], [फ़ोन]।"] },
      ],
    },
  },

  copyright: {
    en: {
      title: "Copyright Policy",
      sections: [
        {
          p: [
            "Material featured on this portal may be reproduced free of charge after taking proper permission by sending a mail to [KMCLU email]. However, the material has to be reproduced accurately and not used in a derogatory manner or in a misleading context. Wherever the material is being published or issued to others, the source must be prominently acknowledged.",
            "The permission to reproduce this material shall not extend to any material which is identified as being copyright of a third party. Authorisation to reproduce such material must be obtained from the departments or copyright holders concerned.",
            "Certificates, answer-sheet copies and receipts issued through this portal are official university documents and may not be altered.",
          ],
        },
      ],
    },
    hi: {
      title: "कॉपीराइट नीति",
      sections: [
        {
          p: [
            "इस पोर्टल की सामग्री को [KMCLU ईमेल] पर अनुमति प्राप्त करने के बाद निःशुल्क पुनः प्रस्तुत किया जा सकता है। सामग्री को सही रूप में प्रस्तुत किया जाए, अपमानजनक या भ्रामक संदर्भ में उपयोग न किया जाए, तथा स्रोत का स्पष्ट उल्लेख किया जाए।",
            "यह अनुमति तृतीय पक्ष के कॉपीराइट वाली सामग्री पर लागू नहीं होती। ऐसी सामग्री हेतु संबंधित कॉपीराइट धारक से अनुमति लें।",
            "इस पोर्टल से जारी प्रमाणपत्र, उत्तर पुस्तिका की प्रतियाँ एवं रसीदें आधिकारिक दस्तावेज़ हैं और इनमें परिवर्तन नहीं किया जा सकता।",
          ],
        },
      ],
    },
  },

  hyperlinking: {
    en: {
      title: "Hyperlinking Policy",
      sections: [
        { h: "Links to external websites", p: ["At many places on this portal you may find links to other websites. These links are placed for your convenience. KMCLU is not responsible for the contents and reliability of the linked websites and does not necessarily endorse the views expressed in them. We cannot guarantee that these links will work all the time and we have no control over the availability of linked pages."] },
        { h: "Links to this portal", p: ["We do not object to you linking directly to the information hosted on this portal and no prior permission is required. However, we would like you to inform us about any links provided to this portal so that you can be informed of any changes or updates. We do not permit our pages to be loaded into frames on your site. The pages of this portal must load into a newly opened browser window of the user."] },
      ],
    },
    hi: {
      title: "हाइपरलिंकिंग नीति",
      sections: [
        { h: "बाहरी वेबसाइटों के लिंक", p: ["इस पोर्टल पर कई स्थानों पर अन्य वेबसाइटों के लिंक हो सकते हैं, जो आपकी सुविधा हेतु दिए गए हैं। लिंक की गई वेबसाइटों की सामग्री एवं विश्वसनीयता के लिए KMCLU उत्तरदायी नहीं है और न ही उनमें व्यक्त विचारों का समर्थन करता है।"] },
        { h: "इस पोर्टल के लिंक", p: ["इस पोर्टल की जानकारी से सीधे लिंक करने पर कोई आपत्ति नहीं है और पूर्व अनुमति आवश्यक नहीं है, परंतु कृपया हमें सूचित करें। हमारे पृष्ठों को आपकी साइट के फ़्रेम में लोड करने की अनुमति नहीं है; ये नई ब्राउज़र विंडो में खुलने चाहिए।"] },
      ],
    },
  },

  disclaimer: {
    en: {
      title: "Disclaimer",
      sections: [
        {
          p: [
            "This portal is the official online service of Khwaja Moinuddin Chishti Language University, Lucknow for certificates, clearances, answer-sheet copies and challenge evaluation.",
            "The status shown on this portal is updated by the departments concerned. In case of a difference between the information on the portal and the university's official records, the official records shall prevail.",
            "Links to other websites are provided for convenience only. The university is not responsible for their content.",
          ],
        },
      ],
    },
    hi: {
      title: "अस्वीकरण",
      sections: [
        {
          p: [
            "यह पोर्टल प्रमाणपत्र, अनापत्ति, उत्तर पुस्तिका की प्रति एवं चुनौती मूल्यांकन हेतु ख्वाजा मुईनुद्दीन चिश्ती भाषा विश्वविद्यालय, लखनऊ की आधिकारिक ऑनलाइन सेवा है।",
            "पोर्टल पर दिखाई गई स्थिति संबंधित विभागों द्वारा अद्यतन की जाती है। पोर्टल की जानकारी एवं विश्वविद्यालय के आधिकारिक अभिलेखों में अंतर होने पर आधिकारिक अभिलेख मान्य होंगे।",
            "अन्य वेबसाइटों के लिंक केवल सुविधा हेतु हैं; उनकी सामग्री के लिए विश्वविद्यालय उत्तरदायी नहीं है।",
          ],
        },
      ],
    },
  },

  accessibility: {
    en: {
      title: "Accessibility Statement",
      sections: [
        {
          p: [
            "We are committed to ensuring that the KMCLU portal is accessible to all users irrespective of device, technology or ability. It has been built with the aim of providing maximum accessibility and usability to its visitors, following the Guidelines for Indian Government Websites (GIGW 3.0) and the Web Content Accessibility Guidelines (WCAG) 2.1 level AA.",
          ],
        },
        {
          h: "Features",
          list: [
            "Skip to main content link at the top of every page.",
            "Text size controls (A-, A, A+) and a high-contrast mode, remembered for your next visit.",
            "Full content in English and Hindi; the page language is announced to screen readers.",
            "All functions can be used with a keyboard; form fields have labels and error messages are announced.",
            "Images carry text alternatives. The security image (CAPTCHA) has a 'new image' option; if you still cannot complete it, contact the help desk for assisted submission.",
          ],
        },
        {
          h: "Known limitations",
          p: ["Scanned answer-sheet copies are images of handwritten pages and cannot be read by screen readers. Contact the examination office for assistance. [KMCLU to list any other known gaps after the accessibility audit.]"],
        },
        { h: "Feedback", p: ["If you face any problem accessing this portal, please use the Feedback page or contact the Web Information Manager listed on the Contact Us page."] },
      ],
    },
    hi: {
      title: "सुगम्यता विवरण",
      sections: [
        { p: ["हम यह सुनिश्चित करने के लिए प्रतिबद्ध हैं कि KMCLU पोर्टल डिवाइस, तकनीक या क्षमता से निरपेक्ष सभी उपयोगकर्ताओं के लिए सुलभ हो। यह भारत सरकार की वेबसाइटों हेतु दिशानिर्देश (GIGW 3.0) एवं WCAG 2.1 स्तर AA के अनुसार विकसित किया गया है।"] },
        {
          h: "सुविधाएँ",
          list: [
            "प्रत्येक पृष्ठ पर 'मुख्य सामग्री पर जाएं' लिंक।",
            "अक्षर आकार नियंत्रण (A-, A, A+) एवं उच्च कंट्रास्ट मोड, जो अगली बार के लिए याद रहते हैं।",
            "अंग्रेज़ी एवं हिंदी में पूर्ण सामग्री; पृष्ठ की भाषा स्क्रीन रीडर को बताई जाती है।",
            "सभी कार्य कीबोर्ड से किए जा सकते हैं; फ़ॉर्म में लेबल हैं और त्रुटि संदेश घोषित होते हैं।",
            "चित्रों के वैकल्पिक पाठ उपलब्ध हैं। सुरक्षा चित्र (CAPTCHA) में 'नया चित्र' विकल्प है; फिर भी कठिनाई हो तो सहायता डेस्क से संपर्क करें।",
          ],
        },
        { h: "ज्ञात सीमाएँ", p: ["उत्तर पुस्तिका की स्कैन प्रतियाँ हस्तलिखित पृष्ठों के चित्र हैं और स्क्रीन रीडर द्वारा पढ़ी नहीं जा सकतीं। सहायता हेतु परीक्षा कार्यालय से संपर्क करें।"] },
        { h: "प्रतिक्रिया", p: ["पोर्टल के उपयोग में कोई समस्या हो तो प्रतिक्रिया पृष्ठ का उपयोग करें या संपर्क पृष्ठ पर दिए वेब सूचना प्रबंधक से संपर्क करें।"] },
      ],
    },
  },

  grievance: {
    en: {
      title: "Grievance Redressal",
      sections: [
        { p: ["If you have a complaint about any service on this portal — an application, payment, refund, certificate or answer-sheet copy — you can raise it with the Grievance Officer. You can also submit it through the Feedback page (choose 'Grievance')."] },
        {
          h: "Grievance Officer",
          list: ["Name: [KMCLU to fill]", "Designation: [e.g. Deputy Registrar (Examinations)]", "Email: [grievance@kmclu.ac.in]", "Phone: [0522-XXXXXXX], [working days, 10:00 to 17:00]", "Address: Khwaja Moinuddin Chishti Language University, Sitapur-Hardoi Bypass Road, Lucknow, Uttar Pradesh [KMCLU to confirm]"],
        },
        { h: "Timelines", list: ["Acknowledgement within [3] working days.", "Resolution within [15] working days. If it needs more time, you will be told why and by when.", "Payment and refund complaints: please quote your receipt number."] },
        { h: "Appeal", p: ["If you are not satisfied with the resolution, you may appeal to the Registrar, KMCLU: [email / address]. You may also use the state's IGRS portal (jansunwai.up.nic.in)."] },
      ],
    },
    hi: {
      title: "शिकायत निवारण",
      sections: [
        { p: ["इस पोर्टल की किसी भी सेवा — आवेदन, भुगतान, शुल्क वापसी, प्रमाणपत्र या उत्तर पुस्तिका की प्रति — से संबंधित शिकायत शिकायत अधिकारी के समक्ष दर्ज की जा सकती है। आप प्रतिक्रिया पृष्ठ ('शिकायत' चुनें) से भी शिकायत भेज सकते हैं।"] },
        { h: "शिकायत अधिकारी", list: ["नाम: [KMCLU द्वारा भरा जाए]", "पदनाम: [जैसे उप कुलसचिव (परीक्षा)]", "ईमेल: [grievance@kmclu.ac.in]", "फ़ोन: [0522-XXXXXXX], [कार्य दिवस, 10:00 से 17:00]", "पता: ख्वाजा मुईनुद्दीन चिश्ती भाषा विश्वविद्यालय, सीतापुर-हरदोई बाईपास रोड, लखनऊ [KMCLU पुष्टि करे]"] },
        { h: "समय-सीमा", list: ["[3] कार्य दिवसों में पावती।", "[15] कार्य दिवसों में निवारण; अधिक समय लगने पर कारण एवं संभावित तिथि बताई जाएगी।", "भुगतान एवं वापसी संबंधी शिकायत में रसीद संख्या अवश्य लिखें।"] },
        { h: "अपील", p: ["निवारण से संतुष्ट न होने पर कुलसचिव, KMCLU को अपील करें: [ईमेल / पता]। आप राज्य के IGRS पोर्टल (jansunwai.up.nic.in) का भी उपयोग कर सकते हैं।"] },
      ],
    },
  },

  archival: {
    en: {
      title: "Content Archival Policy",
      sections: [
        {
          list: [
            "Notices and announcements are shown for as long as they are valid and are then moved to the archive. [KMCLU to confirm the archive location.]",
            "Exam-session information (paper lists, application windows) is archived 1 year after the session's last application date.",
            "Policies on this portal are reviewed at least once a year by the Web Information Manager; the 'last updated' date in the footer shows the latest change.",
            "Records of applications, payments and audit logs are not shown publicly; they are retained as per the Privacy Policy.",
          ],
        },
      ],
    },
    hi: {
      title: "सामग्री संग्रह नीति",
      sections: [
        {
          list: [
            "सूचनाएँ एवं घोषणाएँ उनकी वैधता तक दिखाई जाती हैं, फिर संग्रह में भेज दी जाती हैं। [KMCLU संग्रह स्थान की पुष्टि करे।]",
            "परीक्षा-सत्र संबंधी जानकारी सत्र की अंतिम आवेदन तिथि के 1 वर्ष बाद संग्रहीत की जाती है।",
            "इस पोर्टल की नीतियों की वेब सूचना प्रबंधक द्वारा वर्ष में कम से कम एक बार समीक्षा की जाती है; फ़ुटर में 'अंतिम अद्यतन' तिथि नवीनतम परिवर्तन दर्शाती है।",
            "आवेदन, भुगतान एवं ऑडिट लॉग सार्वजनिक नहीं किए जाते; ये गोपनीयता नीति के अनुसार रखे जाते हैं।",
          ],
        },
      ],
    },
  },

  help: {
    en: {
      title: "Help & FAQ",
      sections: [
        { h: "How do I apply for a certificate?", p: ["Choose 'New request' on the home page, pick the service, enter your enrollment number, roll number and date of birth exactly as in university records, attach the listed documents and submit. Keep the tracking code shown after submission."] },
        { h: "How do I check my application?", p: ["Open 'Track existing request' and enter your enrollment number, roll number and date of birth, or open the link with your tracking code."] },
        { h: "My details are not found", p: ["Your record must be in the student list imported by the university. Contact the examination office with your enrollment number."] },
        { h: "I paid but the status still shows payment due", p: ["Payments are confirmed with the bank automatically, usually within a few minutes and at most within a few hours. If it is still pending after 24 hours, raise a grievance with your receipt or bank reference number. Do not pay again."] },
        { h: "How do I download my certificate?", p: ["When the status is approved, a download button appears on the track page. Enter your date of birth to download it. Every certificate has a QR code; anyone can scan it to verify it on this portal."] },
        { h: "Answer-sheet copy and challenge evaluation", p: ["Use the 'Answer-sheet copy & challenge evaluation' service on the home page while applications are open (normally 30 days after the exam)."] },
        { h: "I cannot read the security image", p: ["Click 'New image' for another one. If you still cannot complete it, contact the help desk on the Contact Us page."] },
      ],
    },
    hi: {
      title: "सहायता एवं प्रश्नोत्तर",
      sections: [
        { h: "प्रमाणपत्र हेतु आवेदन कैसे करें?", p: ["मुखपृष्ठ पर 'नया अनुरोध' चुनें, सेवा चुनें, नामांकन संख्या, अनुक्रमांक एवं जन्म तिथि विश्वविद्यालय अभिलेख के अनुसार दर्ज करें, आवश्यक दस्तावेज़ संलग्न कर जमा करें। जमा करने के बाद दिखाया गया ट्रैकिंग कोड सुरक्षित रखें।"] },
        { h: "आवेदन की स्थिति कैसे देखें?", p: ["'मौजूदा अनुरोध ट्रैक करें' खोलें और नामांकन संख्या, अनुक्रमांक एवं जन्म तिथि दर्ज करें, या ट्रैकिंग कोड वाला लिंक खोलें।"] },
        { h: "मेरा विवरण नहीं मिल रहा", p: ["आपका रिकॉर्ड विश्वविद्यालय द्वारा आयात की गई छात्र सूची में होना चाहिए। अपनी नामांकन संख्या के साथ परीक्षा कार्यालय से संपर्क करें।"] },
        { h: "भुगतान के बाद भी 'भुगतान शेष' दिख रहा है", p: ["भुगतान की पुष्टि बैंक से स्वतः होती है, सामान्यतः कुछ मिनटों में। 24 घंटे बाद भी लंबित हो तो रसीद या बैंक संदर्भ संख्या के साथ शिकायत दर्ज करें। दोबारा भुगतान न करें।"] },
        { h: "प्रमाणपत्र कैसे डाउनलोड करें?", p: ["स्वीकृत होने पर ट्रैक पृष्ठ पर डाउनलोड बटन दिखेगा; जन्म तिथि दर्ज कर डाउनलोड करें। प्रत्येक प्रमाणपत्र पर QR कोड है जिसे स्कैन कर कोई भी इस पोर्टल पर सत्यापन कर सकता है।"] },
        { h: "उत्तर पुस्तिका की प्रति एवं चुनौती मूल्यांकन", p: ["आवेदन खुले होने पर (सामान्यतः परीक्षा के 30 दिन बाद तक) मुखपृष्ठ की 'उत्तर पुस्तिका की प्रति एवं चुनौती मूल्यांकन' सेवा का उपयोग करें।"] },
        { h: "सुरक्षा चित्र पढ़ नहीं पा रहा/रही", p: ["'नया चित्र' पर क्लिक करें। फिर भी कठिनाई हो तो संपर्क पृष्ठ पर दी गई सहायता डेस्क से संपर्क करें।"] },
      ],
    },
  },

  contact: {
    en: {
      title: "Contact Us",
      sections: [
        { h: "Controller of Examination office (portal help desk)", list: ["[Name, designation]", "Phone: [0522-XXXXXXX] (working days, 10:00 to 17:00)", "Email: [coe@kmclu.ac.in]"] },
        { h: "Web Information Manager", p: ["Responsible for the content of this portal (GIGW)."], list: ["[Name, designation]", "Email: [webmaster@kmclu.ac.in]"] },
        { h: "Nodal Officer (IT / security incidents)", list: ["[Name, designation]", "Email: [it@kmclu.ac.in]"] },
        { h: "Address", p: ["Khwaja Moinuddin Chishti Language University, Sitapur-Hardoi Bypass Road, Lucknow, Uttar Pradesh – [PIN] [KMCLU to confirm]"] },
      ],
    },
    hi: {
      title: "संपर्क करें",
      sections: [
        { h: "परीक्षा नियंत्रक कार्यालय (पोर्टल सहायता डेस्क)", list: ["[नाम, पदनाम]", "फ़ोन: [0522-XXXXXXX] (कार्य दिवस, 10:00 से 17:00)", "ईमेल: [coe@kmclu.ac.in]"] },
        { h: "वेब सूचना प्रबंधक", p: ["इस पोर्टल की सामग्री हेतु उत्तरदायी (GIGW)।"], list: ["[नाम, पदनाम]", "ईमेल: [webmaster@kmclu.ac.in]"] },
        { h: "नोडल अधिकारी (आईटी / सुरक्षा घटनाएँ)", list: ["[नाम, पदनाम]", "ईमेल: [it@kmclu.ac.in]"] },
        { h: "पता", p: ["ख्वाजा मुईनुद्दीन चिश्ती भाषा विश्वविद्यालय, सीतापुर-हरदोई बाईपास रोड, लखनऊ, उत्तर प्रदेश – [पिन] [KMCLU पुष्टि करे]"] },
      ],
    },
  },

  "screen-reader": {
    en: {
      title: "Screen Reader Access",
      sections: [
        { p: ["This portal follows GIGW 3.0 and WCAG 2.1 AA so that visually impaired users can use it with screen readers. The following screen readers can be used:"] },
        {
          list: [
            "NVDA (Non Visual Desktop Access) — free, Windows — www.nvaccess.org",
            "JAWS (Job Access With Speech) — commercial, Windows — www.freedomscientific.com",
            "Windows Narrator — built into Windows (Ctrl + Windows + Enter)",
            "VoiceOver — built into macOS and iPhone/iPad",
            "TalkBack — built into Android",
          ],
        },
        { h: "Tips", list: ["Press Tab right after the page loads to reach 'Skip to main content'.", "Use the language toggle at the top right; the page language changes for your screen reader.", "Use your screen reader's headings list to move between sections."] },
      ],
    },
    hi: {
      title: "स्क्रीन रीडर सुविधा",
      sections: [
        { p: ["यह पोर्टल GIGW 3.0 एवं WCAG 2.1 AA का पालन करता है ताकि दृष्टिबाधित उपयोगकर्ता स्क्रीन रीडर से इसका उपयोग कर सकें। निम्न स्क्रीन रीडर उपयोग किए जा सकते हैं:"] },
        { list: ["NVDA — निःशुल्क, Windows — www.nvaccess.org", "JAWS — सशुल्क, Windows — www.freedomscientific.com", "Windows Narrator — Windows में उपलब्ध (Ctrl + Windows + Enter)", "VoiceOver — macOS एवं iPhone/iPad में उपलब्ध", "TalkBack — Android में उपलब्ध"] },
        { h: "सुझाव", list: ["पृष्ठ खुलते ही Tab दबाएँ, 'मुख्य सामग्री पर जाएं' लिंक मिलेगा।", "ऊपर दाईं ओर भाषा बदलें; स्क्रीन रीडर के लिए पृष्ठ की भाषा भी बदल जाती है।", "अनुभागों के बीच जाने के लिए स्क्रीन रीडर की शीर्षक सूची का उपयोग करें।"] },
      ],
    },
  },
};
