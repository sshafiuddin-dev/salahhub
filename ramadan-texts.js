// Ramadan texts (approved line by line, December 2026). The Arabic of each hadith is copied exactly from fawazahmed0/hadith-api
// (public domain), whose numbers match sunnah.com; it is the Prophet's words or the narration, without the chain. The
// English is our own short wording of the meaning, not a published translation. HADITH[d - 1] is the hadith for day d.
export const HADITH = [
  { ar: "مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ", en: "Whoever fasts Ramadan with faith, hoping for Allah’s reward, has his past sins forgiven.", ref: "Bukhari 38, Muslim 760" }, // day 1
  { ar: "مَنْ قَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ", en: "Whoever stands in prayer through Ramadan with faith, hoping for Allah’s reward, has his past sins forgiven.", ref: "Bukhari 37, Muslim 759" }, // day 2
  { ar: "إِذَا دَخَلَ شَهْرُ رَمَضَانَ فُتِّحَتْ أَبْوَابُ السَّمَاءِ، وَغُلِّقَتْ أَبْوَابُ جَهَنَّمَ، وَسُلْسِلَتِ الشَّيَاطِينُ", en: "When the month of Ramadan begins, the gates of heaven are opened, the gates of Hell are closed and the devils are chained.", ref: "Bukhari 1899, Muslim 1079" }, // day 3
  { ar: "قَالَ اللَّهُ كُلُّ عَمَلِ ابْنِ آدَمَ لَهُ إِلاَّ الصِّيَامَ، فَإِنَّهُ لِي، وَأَنَا أَجْزِي بِهِ", en: "Allah said: every deed of the son of Adam is for him except fasting; it is for Me, and I will reward it.", ref: "Bukhari 1904, Muslim 1151" }, // day 4
  { ar: "الصِّيَامُ جُنَّةٌ", en: "Fasting is a shield.", ref: "Bukhari 1894, Muslim 1151" }, // day 5
  { ar: "لِلصَّائِمِ فَرْحَتَانِ يَفْرَحُهُمَا إِذَا أَفْطَرَ فَرِحَ، وَإِذَا لَقِيَ رَبَّهُ فَرِحَ بِصَوْمِهِ", en: "The fasting person has two joys: one when he breaks his fast, and one when he meets his Lord.", ref: "Bukhari 1904, Muslim 1151" }, // day 6
  { ar: "لَخُلُوفُ فَمِ الصَّائِمِ أَطْيَبُ عِنْدَ اللَّهِ تَعَالَى مِنْ رِيحِ الْمِسْكِ", en: "The smell of a fasting person’s mouth is better with Allah than the scent of musk.", ref: "Bukhari 1894, Muslim 1151" }, // day 7
  { ar: "إِنَّ فِي الْجَنَّةِ بَابًا يُقَالُ لَهُ الرَّيَّانُ، يَدْخُلُ مِنْهُ الصَّائِمُونَ يَوْمَ الْقِيَامَةِ، لاَ يَدْخُلُ مِنْهُ أَحَدٌ غَيْرُهُمْ", en: "In Paradise there is a gate called ar-Rayyān; those who fasted will enter through it on the Day of Resurrection, and no one else.", ref: "Bukhari 1896, Muslim 1152" }, // day 8
  { ar: "تَسَحَّرُوا فَإِنَّ فِي السَّحُورِ بَرَكَةً", en: "Eat suhoor, for there is blessing in suhoor.", ref: "Bukhari 1923, Muslim 1095" }, // day 9
  { ar: "لاَ يَزَالُ النَّاسُ بِخَيْرٍ مَا عَجَّلُوا الْفِطْرَ", en: "People will remain in good as long as they hurry to break the fast.", ref: "Bukhari 1957, Muslim 1098" }, // day 10
  { ar: "كَانَ رَسُولُ اللَّهِ صلى الله عليه وسلم يُفْطِرُ عَلَى رُطَبَاتٍ قَبْلَ أَنْ يُصَلِّيَ فَإِنْ لَمْ تَكُنْ رُطَبَاتٌ فَعَلَى تَمَرَاتٍ فَإِنْ لَمْ تَكُنْ حَسَا حَسَوَاتٍ مِنْ مَاءٍ", en: "The Prophet ﷺ broke his fast with fresh dates before praying; if there were none, with dried dates; if none, with a few sips of water.", ref: "Abu Dawud 2356, Tirmidhi 696" }, // day 11
  { ar: "إِذَا أَقْبَلَ اللَّيْلُ مِنْ هَا هُنَا، وَأَدْبَرَ النَّهَارُ مِنْ هَا هُنَا، وَغَرَبَتِ الشَّمْسُ، فَقَدْ أَفْطَرَ الصَّائِمُ", en: "When night comes from this side, the day leaves from that side and the sun has set, the fasting person breaks his fast.", ref: "Bukhari 1954, Muslim 1100" }, // day 12
  { ar: "مَنْ لَمْ يَدَعْ قَوْلَ الزُّورِ وَالْعَمَلَ بِهِ فَلَيْسَ لِلَّهِ حَاجَةٌ فِي أَنْ يَدَعَ طَعَامَهُ وَشَرَابَهُ", en: "Whoever does not leave false speech and acting on it, Allah has no need of him leaving his food and drink.", ref: "Bukhari 1903" }, // day 13
  { ar: "وَإِذَا كَانَ يَوْمُ صَوْمِ أَحَدِكُمْ، فَلاَ يَرْفُثْ وَلاَ يَصْخَبْ، فَإِنْ سَابَّهُ أَحَدٌ، أَوْ قَاتَلَهُ فَلْيَقُلْ إِنِّي امْرُؤٌ صَائِمٌ", en: "On a day one of you is fasting, let him not speak obscenely or shout; if someone insults or fights him, let him say: I am fasting.", ref: "Bukhari 1904, Muslim 1151" }, // day 14
  { ar: "إِذَا نَسِيَ فَأَكَلَ وَشَرِبَ فَلْيُتِمَّ صَوْمَهُ، فَإِنَّمَا أَطْعَمَهُ اللَّهُ وَسَقَاهُ", en: "Whoever forgets and eats or drinks while fasting, let him complete his fast, for Allah fed him and gave him drink.", ref: "Bukhari 1933, Muslim 1155" }, // day 15
  { ar: "مَنْ فَطَّرَ صَائِمًا كَانَ لَهُ مِثْلُ أَجْرِهِ غَيْرَ أَنَّهُ لاَ يَنْقُصُ مِنْ أَجْرِ الصَّائِمِ شَيْئًا", en: "Whoever gives a fasting person food to break his fast has a reward like his, without any less for the one fasting.", ref: "Tirmidhi 807" }, // day 16
  { ar: "مَنْ صَامَ يَوْمًا فِي سَبِيلِ اللَّهِ بَعَّدَ اللَّهُ وَجْهَهُ عَنِ النَّارِ سَبْعِينَ خَرِيفًا", en: "Whoever fasts a day for the sake of Allah, Allah keeps his face seventy years away from the Fire.", ref: "Bukhari 2840, Muslim 1153" }, // day 17
  { ar: "كَانَ رَسُولُ اللَّهِ صلى الله عليه وسلم أَجْوَدَ النَّاسِ، وَكَانَ أَجْوَدُ مَا يَكُونُ فِي رَمَضَانَ حِينَ يَلْقَاهُ جِبْرِيلُ", en: "The Prophet ﷺ was the most generous of people, and most generous of all in Ramadan, when Jibrīl met him.", ref: "Bukhari 6, Muslim 2308" }, // day 18
  { ar: "كَانَ يَعْرِضُ عَلَى النَّبِيِّ صلى الله عليه وسلم الْقُرْآنَ كُلَّ عَامٍ مَرَّةً، فَعَرَضَ عَلَيْهِ مَرَّتَيْنِ فِي الْعَامِ الَّذِي قُبِضَ", en: "Jibrīl went over the Quran with the Prophet ﷺ once every year, and twice in the year he passed away.", ref: "Bukhari 4998" }, // day 19
  { ar: "إِنَّهُ مَنْ قَامَ مَعَ الإِمَامِ حَتَّى يَنْصَرِفَ كُتِبَ لَهُ قِيَامُ لَيْلَةٍ", en: "Whoever prays with the imam until he finishes, it is written for him as if he prayed the whole night.", ref: "Tirmidhi 806" }, // day 20
  { ar: "كَانَ رَسُولُ اللَّهِ صلى الله عليه وسلم يَجْتَهِدُ فِي الْعَشْرِ الأَوَاخِرِ مَا لاَ يَجْتَهِدُ فِي غَيْرِهِ", en: "In the last ten nights, the Prophet ﷺ strove in worship more than at any other time.", ref: "Muslim 1175" }, // day 21
  { ar: "كَانَ النَّبِيُّ صلى الله عليه وسلم إِذَا دَخَلَ الْعَشْرُ شَدَّ مِئْزَرَهُ، وَأَحْيَا لَيْلَهُ، وَأَيْقَظَ أَهْلَهُ", en: "When the last ten nights began, the Prophet ﷺ tightened his waist-wrap, stayed up the night and woke his family.", ref: "Bukhari 2024, Muslim 1174" }, // day 22
  { ar: "تَحَرَّوْا لَيْلَةَ الْقَدْرِ فِي الْوِتْرِ مِنَ الْعَشْرِ الأَوَاخِرِ مِنْ رَمَضَانَ", en: "Seek Laylat al-Qadr in the odd nights of the last ten nights of Ramadan.", ref: "Bukhari 2017" }, // day 23
  { ar: "مَنْ قَامَ لَيْلَةَ الْقَدْرِ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ", en: "Whoever stands in prayer on Laylat al-Qadr with faith, hoping for Allah’s reward, has his past sins forgiven.", ref: "Bukhari 1901, Muslim 760" }, // day 24
  { ar: "لِلَّهِ فِيهِ لَيْلَةٌ خَيْرٌ مِنْ أَلْفِ شَهْرٍ مَنْ حُرِمَ خَيْرَهَا فَقَدْ حُرِمَ", en: "In Ramadan there is a night better than a thousand months; whoever is kept from its good has truly lost out.", ref: "Nasa’i 2106" }, // day 25
  { ar: "أَنَّ النَّبِيَّ صلى الله عليه وسلم كَانَ يَعْتَكِفُ الْعَشْرَ الأَوَاخِرَ مِنْ رَمَضَانَ حَتَّى تَوَفَّاهُ اللَّهُ", en: "The Prophet ﷺ stayed in the masjid (iʿtikāf) in the last ten nights of Ramadan until Allah took him.", ref: "Bukhari 2026, Muslim 1172" }, // day 26
  { ar: "فَإِنَّ عُمْرَةً فِي رَمَضَانَ حَجَّةٌ", en: "ʿUmrah in Ramadan is equal to Hajj in reward.", ref: "Bukhari 1782, Muslim 1256" }, // day 27
  { ar: "صُومُوا لِرُؤْيَتِهِ، وَأَفْطِرُوا لِرُؤْيَتِهِ، فَإِنْ غُبِّيَ عَلَيْكُمْ فَأَكْمِلُوا عِدَّةَ شَعْبَانَ ثَلاَثِينَ", en: "Fast when you see the new moon and stop fasting when you see it; if it is hidden from you, complete thirty days of Shaʿbān.", ref: "Bukhari 1909, Muslim 1081" }, // day 28
  { ar: "فَرَضَ رَسُولُ اللَّهِ صلى الله عليه وسلم زَكَاةَ الْفِطْرِ صَاعًا مِنْ تَمْرٍ، أَوْ صَاعًا مِنْ شَعِيرٍ عَلَى الْعَبْدِ وَالْحُرِّ، وَالذَّكَرِ وَالأُنْثَى، وَالصَّغِيرِ وَالْكَبِيرِ مِنَ الْمُسْلِمِينَ، وَأَمَرَ بِهَا أَنْ تُؤَدَّى قَبْلَ خُرُوجِ النَّاسِ إِلَى الصَّلاَةِ", en: "The Prophet ﷺ made Zakāt al-Fiṭr obligatory, a ṣāʿ of dates or barley for every Muslim, young and old, and ordered that it be given before the people go out to the Eid prayer.", ref: "Bukhari 1503, Muslim 984" }, // day 29
  { ar: "مَنْ صَامَ رَمَضَانَ ثُمَّ أَتْبَعَهُ سِتًّا مِنْ شَوَّالٍ كَانَ كَصِيَامِ الدَّهْرِ", en: "Whoever fasts Ramadan and follows it with six days of Shawwāl, it is as if he fasted for a lifetime.", ref: "Muslim 1164" }, // day 30
];

// Laylat al-Qadr, Tirmidhi 3513, as the text of the collection gives it (with karīm)
export const QADR = {
  ar: "اللَّهُمَّ إِنَّكَ عَفُوٌّ كَرِيمٌ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
  tr: 'Allāhumma innaka ʿafuwwun karīmun tuḥibbul-ʿafwa faʿfu ʿannī',
  en: 'O Allah, You are the One who pardons, the Generous, and You love to pardon, so pardon me.',
  ref: 'Tirmidhi 3513',
};

// A dua for each third of the month: sound duas, shown as duas to make (the report that names the thirds is weak, so it is not cited)
export const THIRDS = [
  { ar: 'رَبِّ اغْفِرْ وَارْحَمْ وَأَنتَ خَيْرُ الرَّاحِمِينَ', tr: 'Rabbighfir warḥam wa anta khayrur-rāḥimīn', en: 'My Lord, forgive and have mercy, and You are the best of those who show mercy.', ref: 'Quran 23:118' },
  { ar: 'أَسْتَغْفِرُ اللَّهَ رَبِّي مِنْ كُلِّ ذَنْبٍ وَأَتُوبُ إِلَيْهِ', tr: 'Astaghfirullāha rabbī min kulli dhanbin wa atūbu ilayh', en: 'I ask Allah, my Lord, to forgive every sin, and I turn to Him in repentance.', ref: 'A dua to make, no collection cited' },
  { ar: 'اللَّهُمَّ أَجِرْنِي مِنَ النَّارِ', tr: 'Allāhumma ajirnī minan-nār', en: 'O Allah, save me from the Fire.', ref: 'A dua to make, no collection cited' },
];

// Eid al-Fitr. The takbir is Ibn Mas'ud's wording (Musannaf Ibn Abi Shaybah 5769 in al-Shathri's numbering, sahih); the verse
// is Quran 2:185's close, copied from the King Fahd Complex Uthmani Hafs text (v13) in fawazahmed0/quran-api; the greeting has no collection cited. Zakat al-Fitr and the six days
// of Shawwal are reminders, in English only.
export const EID = {
  takbir: { ar: 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ', tr: 'Allāhu akbar, Allāhu akbar, lā ilāha illallāh, wallāhu akbar, Allāhu akbar, wa lillāhil-ḥamd', en: 'Allah is the Greatest, Allah is the Greatest. There is no god but Allah. Allah is the Greatest, Allah is the Greatest, and all praise is for Allah.', ref: 'Ibn Abī Shaybah 5769, from Ibn Masʿūd' },
  ayah: { ar: 'وَلِتُكۡمِلُواْ ٱلۡعِدَّةَ وَلِتُكَبِّرُواْ ٱللَّهَ عَلَىٰ مَا هَدَىٰكُمۡ وَلَعَلَّكُمۡ تَشۡكُرُونَ', tr: '', en: '…so that you complete the number of days, and proclaim Allah’s greatness for having guided you, so that you may be grateful.', ref: 'Quran 2:185' },
  greet: { ar: 'تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ', tr: 'Taqabbal Allāhu minnā wa minkum', en: 'May Allah accept from us and from you', ref: 'A greeting to say, no collection cited' },
  zakat: { ar: '', tr: '', en: 'Pay Zakāt al-Fiṭr before the Eid salah', ref: 'Bukhari 1503' },
  shawwal: { ar: '', tr: '', en: 'Fast six days of Shawwāl: with Ramadan, it is as if you fasted the whole year', ref: 'Muslim 1164' },
};
