/**
 * Exam mode test lines, written separately from the phrase bank and in different words, to
 * measure matching honestly. Never copy these into phrases.ts: the point is to see how the bank
 * copes with wording it hasn't seen.
 */
import type { IntentKey } from './phrases';

/** One line → the step it means. */
export const SINGLE: [string, IntentKey][] = [
  // monitor and arrest
  ['slap the AED pads on him', 'do:pads'], ['get the defib on the chest', 'do:pads'], ['attach the defibrillation pads', 'do:pads'], ['pads please', 'do:pads'], ['put pads on the patient', 'do:pads'],
  ['hook him up to the 3-lead', 'do:leads'], ['can we get an ECG on her', 'do:leads'], ['place the electrodes', 'do:leads'], ['monitor leads on', 'do:leads'], ['attach EKG', 'do:leads'],
  ['throw a sat probe on her finger', 'do:spo2_probe'], ["what's her O2 sat", 'do:spo2_probe'], ['get a pulse ox reading', 'do:spo2_probe'], ['check oxygen saturation', 'do:spo2_probe'], ['sats', 'do:spo2_probe'],
  ["let's get a BP", 'do:bp_cuff'], ['check blood pressure please', 'do:bp_cuff'], ['cuff him', 'do:bp_cuff'], ['can you get me a full set of vitals', 'do:bp_cuff'], ['take her pressure', 'do:bp_cuff'],
  ['put a nasal capnography line on', 'do:etco2_line'], ['get end-tidal on him', 'do:etco2_line'], ['add capno', 'do:etco2_line'], ['ETCO2 please', 'do:etco2_line'],
  ['check her temperature', 'do:temp_probe'], ['get a temp', 'do:temp_probe'], ['is he running hot, check temp', 'do:temp_probe'], ['take a tympanic temperature', 'do:temp_probe'],
  ['analyse now', 'do:analyze'], ['everyone clear, analyzing', 'do:analyze'], ['push analyze on the AED', 'do:analyze'], ['let it analyse the rhythm', 'do:analyze'],
  ['shock him', 'do:shock'], ["I'm clear, you're clear, everybody's clear, shocking", 'do:shock'], ['deliver shock now', 'do:shock'], ['push the shock button', 'do:shock'],
  ['start compressions now', 'do:cpr_start'], ['begin CPR', 'do:cpr_start'], ['get on the chest and start pushing', 'do:cpr_start'], ['resume chest compressions', 'do:cpr_start'], ['go back on the chest', 'do:cpr_start'],
  ['stop compressions', 'do:cpr_stop'], ['hands off', 'do:cpr_stop'], ['pause CPR', 'do:cpr_stop'], ['hold CPR for a pulse check', 'do:cpr_stop'],
  ['switch out on compressions', 'do:switch_compressor'], ["let's change compressors", 'do:switch_compressor'], ['swap compressors', 'do:switch_compressor'], ['you take over compressions', 'do:switch_compressor'],
  // airway and breathing
  ['sit him upright', 'do:position'], ['put her in a position of comfort', 'do:position'], ['roll him into recovery position', 'do:position'], ['tilt the head and lift the chin', 'do:position'], ['jaw thrust to open the airway', 'do:position'], ['let her sit up tripod', 'do:position'],
  ['suction him', 'do:suction'], ['suction the vomit out', 'do:suction'], ['use the yankauer', 'do:suction'], ['clear secretions with suction', 'do:suction'],
  ['do abdominal thrusts', 'do:clear_fbao'], ['give 5 back blows', 'do:clear_fbao'], ['heimlich manoeuvre', 'do:clear_fbao'], ['remove the obstruction with magills', 'do:clear_fbao'], ['get the foreign body out of his airway', 'do:clear_fbao'],
  ['size up an OPA and put it in', 'do:opa'], ['oral airway please', 'do:opa'], ['insert oropharyngeal', 'do:opa'], ['pop in an OPA', 'do:opa'],
  ['put an NPA in', 'do:npa'], ['nasopharyngeal airway in the left nare', 'do:npa'], ['lube up an NPA and insert', 'do:npa'], ['nasal airway', 'do:npa'],
  ['ventilate with the pocket mask', 'do:pocket_mask'], ['use the pocket mask for breaths', 'do:pocket_mask'], ['pocket mask ventilations', 'do:pocket_mask'],
  ['start bagging him', 'do:bvm'], ['assist with BVM', 'do:bvm'], ['bag valve mask', 'do:bvm'], ['ventilate at 1 every 6 seconds with the bag', 'do:bvm'], ['give him breaths with the BVM', 'do:bvm'], ['bag her', 'do:bvm'],
  ['nasal prongs at 4 litres', 'do:o2_nc'], ['put on nasal cannula', 'do:o2_nc'], ['NC 2 lpm', 'do:o2_nc'], ['oxygen via nasal cannula', 'do:o2_nc'],
  ['NRB 15 litres', 'do:o2_nrb'], ['put a non-rebreather on her', 'do:o2_nrb'], ['apply O2 by non rebreather', 'do:o2_nrb'], ['get her on some oxygen', 'do:o2_nrb'], ['high flow O2 please', 'do:o2_nrb'], ['O2 at 15 L by NRB', 'do:o2_nrb'],
  ['take off the oxygen', 'do:o2_stop'], ['turn the O2 off', 'do:o2_stop'], ['stop oxygen', 'do:o2_stop'],
  ["let's slow down your breathing", 'do:coach_breathing'], ['coach him to breathe slowly', 'do:coach_breathing'], ['breathe in slowly with me', 'do:coach_breathing'], ['calm her and coach her breathing', 'do:coach_breathing'],
  ['increase CPAP to 7.5', 'do:cpap_pressure'], ['titrate CPAP up', 'do:cpap_pressure'], ['bump the CPAP up', 'do:cpap_pressure'], ['turn CPAP down to 5', 'do:cpap_pressure'],
  ['remove the CPAP mask', 'do:cpap_off'], ['take CPAP off', 'do:cpap_off'], ['discontinue the CPAP', 'do:cpap_off'],
  // bleeding and trauma
  ['put direct pressure on the wound', 'do:direct_pressure'], ['hold pressure on the bleeding', 'do:direct_pressure'], ['press firmly on the cut', 'do:direct_pressure'], ['apply firm pressure', 'do:direct_pressure'], ['pressure bandage', 'do:direct_pressure'],
  ['pack it with hemostatic gauze', 'do:hemostatic'], ['use quickclot', 'do:hemostatic'], ['hemostatic agent in the wound', 'do:hemostatic'],
  ['tourniquet high and tight', 'do:tourniquet'], ['put on a TQ', 'do:tourniquet'], ['apply tourniquet to the thigh', 'do:tourniquet'], ['tournequet on the arm', 'do:tourniquet'], ['CAT on the leg', 'do:tourniquet'],
  ["stabilize the knife, don't pull it out", 'do:stabilize_object'], ['secure the impaled object with bulky dressings', 'do:stabilize_object'], ['stabilise the object in place', 'do:stabilize_object'],
  ['cover the bowel with moist sterile dressing', 'do:moist_dressing'], ['wet dressing over the evisceration', 'do:moist_dressing'], ['moist dressing', 'do:moist_dressing'],
  ['shield the eye', 'do:eye_shield'], ['put an eye cup over it', 'do:eye_shield'], ['cover the injured eye', 'do:eye_shield'],
  ['splint the wrist', 'do:splint'], ['immobilize the leg with a splint', 'do:splint'], ['sling and swath the arm', 'do:splint'], ['splint it in the position found', 'do:splint'],
  ['hold manual c-spine', 'do:smr'], ['apply a c collar', 'do:smr'], ['spinal motion restriction please', 'do:smr'], ['immobilize his neck', 'do:smr'], ['maintain c-spine', 'do:smr'],
  // calls and transport
  ['call for ALS backup', 'do:backup'], ['get paramedics on the way', 'do:backup'], ['call 9-1-1', 'do:backup'], ['request another unit', 'do:backup'], ['radio for more help', 'do:backup'],
  ["let's transport", 'do:transport'], ['load him up and go', 'do:transport'], ['get her to hospital now', 'do:transport'], ['package for transport', 'do:transport'], ['lights and sirens to the hospital', 'do:transport'],
  ['call the hospital', 'do:notify'], ['give the ER a heads up', 'do:notify'], ['patch to the receiving facility', 'do:notify'], ['notify trauma team', 'do:notify'],
  // exam
  ['is the scene safe to enter', 'assess:scene'], ['scene size up', 'assess:scene'], ['put on gloves and look for hazards', 'assess:scene'], ['what is the mechanism', 'assess:scene'], ['BSI scene safe', 'assess:scene'],
  ['check his level of consciousness', 'assess:loa'], ['is she alert and oriented', 'assess:loa'], ['AVPU', 'assess:loa'], ['sir can you hear me', 'assess:loa'], ['check responsiveness', 'assess:loa'], ['is he responsive', 'assess:loa'],
  ['get a GCS', 'assess:gcs'], ['what is her glasgow', 'assess:gcs'], ['calculate a GCS score', 'assess:gcs'],
  ['look at the airway', 'assess:airway'], ['is his airway open', 'assess:airway'], ['open her mouth and check the airway', 'assess:airway'], ['check for airway obstruction', 'assess:airway'], ['airway patent?', 'assess:airway'],
  ['check his breathing', 'assess:breathing'], ['is she breathing adequately', 'assess:breathing'], ['count the resp rate', 'assess:breathing'], ['look at his chest rise', 'assess:breathing'], ['how fast is he breathing', 'assess:breathing'], ['work of breathing?', 'assess:breathing'],
  ['auscultate the chest', 'assess:auscultate'], ['listen to lung sounds', 'assess:auscultate'], ['listen for wheezing', 'assess:auscultate'], ['breath sounds bilaterally', 'assess:auscultate'], ['listen to her lungs', 'assess:auscultate'], ['get my stethoscope on the chest', 'assess:auscultate'],
  ['feel for a radial', 'assess:pulse'], ['check carotid', 'assess:pulse'], ['does she have a pulse', 'assess:pulse'], ['what is his heart rate', 'assess:pulse'], ['check pulse', 'assess:pulse'],
  ['what does his skin look like', 'assess:skin'], ['skin colour and temp', 'assess:skin'], ['is she sweaty', 'assess:skin'], ['check skin condition', 'assess:skin'], ['is he cyanotic', 'assess:skin'],
  ['check his pupils', 'assess:pupils'], ['are the pupils equal', 'assess:pupils'], ['pen light in the eyes', 'assess:pupils'],
  ['check CSMs', 'assess:csm'], ['check distal circulation sensation and motor', 'assess:csm'], ['can you wiggle your fingers', 'assess:csm'], ['check cap refill distal', 'assess:csm'],
  ["check her sugar", 'assess:bgl'], ['blood glucose level', 'assess:bgl'], ['do a BGL', 'assess:bgl'], ['poke for sugar', 'assess:bgl'],
  ['does he gag', 'assess:gag'], ['check gag reflex', 'assess:gag'], ['is there a gag', 'assess:gag'],
  ['do a full head to toe', 'assess:head_to_toe'], ['secondary assessment', 'assess:head_to_toe'], ['rapid body scan', 'assess:life_threats'], ['check for other injuries', 'assess:head_to_toe'], ['do a blood sweep', 'assess:life_threats'],
  ['expose the injury', 'assess:wound'], ['inspect the wound', 'assess:wound'], ['let me see the cut', 'assess:wound'], ['look at the injury site', 'assess:wound'],
  // history
  ['what happened to you today, why did you call', 'ask:chief_complaint'], ["what's bothering you today", 'ask:chief_complaint'], ['what is the problem', 'ask:chief_complaint'], ['how are you feeling right now', 'ask:chief_complaint'],
  ['when did this start', 'ask:onset'], ['what time did it begin', 'ask:onset'], ['was it sudden', 'ask:onset'], ['what were you doing when it started', 'ask:onset'],
  ['does anything make it worse', 'ask:provocation'], ['does anything help', 'ask:provocation'], ['is it worse when you move', 'ask:provocation'],
  ['describe it for me', 'ask:quality'], ['is it sharp, dull or crushing', 'ask:quality'], ['what does the pain feel like', 'ask:quality'],
  ['where is the pain', 'ask:region'], ['does it go anywhere else', 'ask:region'], ['point to where it hurts', 'ask:region'], ['any radiation', 'ask:region'],
  ['rate your pain out of ten', 'ask:severity'], ['how bad is it 1 to 10', 'ask:severity'], ['how severe is your pain', 'ask:severity'],
  ['how long has this been going on', 'ask:time'], ['has it been constant', 'ask:time'], ['how long have you had this', 'ask:time'],
  ['any other symptoms', 'ask:symptoms'], ['are you nauseous or dizzy', 'ask:symptoms'], ['anything else bothering you', 'ask:symptoms'], ['any shortness of breath', 'ask:symptoms'],
  ['any allergies', 'ask:allergies'], ['allergic to any meds', 'ask:allergies'], ['do you have any allergies to medications', 'ask:allergies'], ['are you allergic to anything', 'ask:allergies'],
  ['what meds are you on', 'ask:medications'], ['do you take any medications', 'ask:medications'], ['any prescription medications', 'ask:medications'], ['what do you take every day', 'ask:medications'], ['can I see your med list', 'ask:medications'],
  ['any medical history', 'ask:pmhx'], ['do you have any medical problems', 'ask:pmhx'], ['history of asthma or COPD', 'ask:pmhx'], ['any heart or lung problems', 'ask:pmhx'], ['past medical hx', 'ask:pmhx'],
  ['when did you last eat', 'ask:last_oral'], ['last oral intake', 'ask:last_oral'], ['when was your last meal', 'ask:last_oral'],
  ['what happened leading up to this', 'ask:events'], ['tell me how this happened', 'ask:events'], ['what were you doing before', 'ask:events'], ['what led to this', 'ask:events'],
  ['when was the last time you took it', 'ask:last_dose'], ['when did you take your last dose', 'ask:last_dose'], ['have you taken any tylenol today', 'ask:last_dose'],
  ['have you ever taken advil', 'ask:prior_nsaid'], ['have you had ibuprofen before without problems', 'ask:prior_nsaid'], ['ever taken an anti inflammatory', 'ask:prior_nsaid'],
  ['is there any chance you are pregnant', 'ask:pregnancy'], ['are you pregnant', 'ask:pregnancy'], ['when was your last period', 'ask:pregnancy'],
  ['do you take blood thinners', 'ask:blood_thinners'], ['are you on any anticoagulants', 'ask:blood_thinners'], ['are you on warfarin', 'ask:blood_thinners'],
  ['do you take steroids', 'ask:steroids'], ['are you on prednisone', 'ask:steroids'], ['taking any steroids', 'ask:steroids'],
  ['have you vomited', 'ask:vomiting'], ['any throwing up', 'ask:vomiting'], ['are you vomiting', 'ask:vomiting'],
  ['are you able to swallow a pill', 'ask:swallow'], ['can you swallow', 'ask:swallow'], ['trouble swallowing', 'ask:swallow'],
  ['do you have a fever', 'ask:fever'], ['any fevers or chills', 'ask:fever'], ['have you been feeling feverish', 'ask:fever'],
  ['what is your name', 'ask:identity'], ['can I get your name and birthday', 'ask:identity'], ['date of birth', 'ask:identity'], ['what is your full name', 'ask:identity'],
  // directive items
  ['salbutamol 8 puffs', 'give:salbutamol'], ['give him his ventolin', 'give:salbutamol'], ['administer salbutamol via MDI', 'give:salbutamol'], ['set up a salbutamol neb', 'give:salbutamol'], ['ventolin inhaler', 'give:salbutamol'],
  ['give IM epi', 'give:epinephrine'], ['epinephrine intramuscular', 'give:epinephrine'], ['adrenaline IM 0.5', 'give:epinephrine'], ['give epinephrine 1 to 1000', 'give:epinephrine'],
  ['dexamethasone PO', 'give:dexamethasone'], ['give dex', 'give:dexamethasone'], ['give decadron', 'give:dexamethasone'],
  ['put him on CPAP', 'give:cpap'], ['apply CPAP at 5', 'give:cpap'], ["let's do CPAP", 'give:cpap'], ['CPAP mask on', 'give:cpap'],
  ['i-gel', 'give:sga'], ['insert a supraglottic airway', 'give:sga'], ['place an igel', 'give:sga'], ['put in a king tube', 'give:sga'],
  ['tylenol 1000', 'give:acetaminophen'], ['give acetaminophen', 'give:acetaminophen'], ['give paracetamol for the pain', 'give:acetaminophen'],
  ['advil 400', 'give:ibuprofen'], ['give ibuprofen for pain', 'give:ibuprofen'], ['give motrin', 'give:ibuprofen'],
];

/** Lines with spelling slips or speech-to-text mistakes. */
export const SLIPS: [string, IntentKey][] = [
  ['torniquet', 'do:tourniquet'], ['turniquet on the leg', 'do:tourniquet'], ['tourniquit', 'do:tourniquet'],
  ['salbutomol', 'give:salbutamol'], ['salbutamal puffs', 'give:salbutamol'], ['albuteral', 'give:salbutamol'],
  ['allergys', 'ask:allergies'], ['any alergies', 'ask:allergies'], ['medicatoins', 'ask:medications'], ['medicaitons', 'ask:medications'],
  ['ausculate the chest', 'assess:auscultate'], ['ascultate lungs', 'assess:auscultate'],
  ['non rebreather mask', 'do:o2_nrb'], ['non-rebreather', 'do:o2_nrb'], ['nasal canula', 'do:o2_nc'],
  ['respirashuns', 'assess:breathing'], ['pupls', 'assess:pupils'], ['glucometre', 'assess:bgl'],
  ['epinepherine', 'give:epinephrine'], ['ibuprophen', 'give:ibuprofen'], ['acetaminofen', 'give:acetaminophen'], ['dexamethazone', 'give:dexamethasone'],
  ['uh okay can you tell me um what medications you take', 'ask:medications'], ['so um are you allergic to anything', 'ask:allergies'], ["okay I'm going to listen to your chest now", 'assess:auscultate'], ["alright I'm just gonna check your pulse", 'assess:pulse'],
  ["I'm going to put some oxygen on you", 'do:o2_nrb'], ["we're gonna call for backup", 'do:backup'],
];

/** Lines that should not act on anything. */
export const NO_MATCH: string[] = [
  "I'm going to wash my hands", "what's the weather like", 'hello', 'okay', 'thanks', 'good job', 'hmm', 'let me think', 'what time is it', 'nice to meet you',
  "don't give salbutamol", 'do not apply a tourniquet', "we won't do CPAP", 'hold off on the epi', "don't start CPR yet", 'no need for oxygen',
  'I love pizza', 'turn on the radio', 'open the window', 'where are my keys', 'the patient is fine', 'cancel that',
];

/** Lines with more than one step, in order. */
export const MULTI: [string, IntentKey[]][] = [
  ['check airway and breathing', ['assess:airway', 'assess:breathing']],
  ['check her airway, breathing and pulse', ['assess:airway', 'assess:breathing', 'assess:pulse']],
  ['put on a non rebreather and get a set of vitals', ['do:o2_nrb', 'do:bp_cuff']],
  ['allergies, medications, past history', ['ask:allergies', 'ask:medications', 'ask:pmhx']],
  ['apply a tourniquet then call for ALS', ['do:tourniquet', 'do:backup']],
  ['hold c-spine and check LOA', ['do:smr', 'assess:loa']],
  ['pads on and start compressions', ['do:pads', 'do:cpr_start']],
  ['listen to the chest then check sats', ['assess:auscultate', 'do:spo2_probe']],
  ['sit her up and coach her breathing', ['do:position', 'do:coach_breathing']],
  ['any allergies and are you on any blood thinners', ['ask:allergies', 'ask:blood_thinners']],
  ['expose the wound and apply direct pressure', ['assess:wound', 'do:direct_pressure']],
  ['load and go, notify the hospital', ['do:transport', 'do:notify']],
];

/**
 * Held out: written after the cut-offs were tuned, and never used to change the bank or the
 * cut-offs. The honest measure of how matching copes with new wording.
 */
export const HOLDOUT: [string, IntentKey][] = [
  ['defib pads on now', 'do:pads'], ['hook up the AED', 'do:pads'], ['3-lead on please', 'do:leads'], ['get him on the cardiac monitor', 'do:leads'],
  ['pulse ox', 'do:spo2_probe'], ['let me get a sat', 'do:spo2_probe'], ['BP cuff on', 'do:bp_cuff'], ['check vitals', 'do:bp_cuff'], ['I want a blood pressure', 'do:bp_cuff'],
  ['capnography please', 'do:etco2_line'], ['temperature check', 'do:temp_probe'], ['analyze rhythm', 'do:analyze'], ['deliver a shock', 'do:shock'],
  ['start CPR now', 'do:cpr_start'], ['compressions please', 'do:cpr_start'], ['stop CPR', 'do:cpr_stop'], ['off the chest', 'do:cpr_stop'], ['switch on compressions', 'do:switch_compressor'],
  ['sit her upright', 'do:position'], ['recovery position', 'do:position'], ['head tilt chin lift', 'do:position'], ['suction his mouth out', 'do:suction'],
  ['back blows and chest thrusts', 'do:clear_fbao'], ['clear his airway obstruction', 'do:clear_fbao'], ['put an OPA in', 'do:opa'], ['measure and insert an oral airway', 'do:opa'],
  ['NPA please', 'do:npa'], ['insert nasal airway', 'do:npa'], ['breaths with a pocket mask', 'do:pocket_mask'], ['bag valve mask ventilation', 'do:bvm'], ['BVM at 10 breaths a minute', 'do:bvm'],
  ['nasal cannula 2 litres', 'do:o2_nc'], ['oxygen via NRB at 15', 'do:o2_nrb'], ['non-rebreather 15 lpm', 'do:o2_nrb'], ['O2 off', 'do:o2_stop'],
  ['coach his breathing', 'do:coach_breathing'], ['slow breaths with me', 'do:coach_breathing'], ['increase CPAP', 'do:cpap_pressure'], ['CPAP off', 'do:cpap_off'],
  ['apply direct pressure', 'do:direct_pressure'], ['hold pressure on the leg wound', 'do:direct_pressure'], ['hemostatic gauze', 'do:hemostatic'], ['pack the wound with quickclot', 'do:hemostatic'],
  ['apply tourniquet', 'do:tourniquet'], ['TQ on the arm', 'do:tourniquet'], ['secure the impaled object', 'do:stabilize_object'], ['cover the intestines with moist dressing', 'do:moist_dressing'],
  ['eye shield on the right eye', 'do:eye_shield'], ['splint the forearm', 'do:splint'], ['c-collar', 'do:smr'], ['manual inline stabilization', 'do:smr'],
  ['call for paramedics', 'do:backup'], ['request ALS', 'do:backup'], ['load and go', 'do:transport'], ['transport to hospital', 'do:transport'], ['patch to the ER', 'do:notify'], ['notify receiving hospital', 'do:notify'],
  ['scene safe?', 'assess:scene'], ['gloves on, scene safe', 'assess:scene'], ['what is his LOA', 'assess:loa'], ['is she conscious', 'assess:loa'], ['GCS please', 'assess:gcs'],
  ['check airway', 'assess:airway'], ['is anything in his mouth', 'assess:airway'], ['assess breathing', 'assess:breathing'], ['what is the respiratory rate', 'assess:breathing'],
  ['listen to his chest', 'assess:auscultate'], ['auscultate lung fields', 'assess:auscultate'], ['check radial pulse', 'assess:pulse'], ['is there a pulse', 'assess:pulse'],
  ['check skin colour', 'assess:skin'], ['is he pale', 'assess:skin'], ['check pupils please', 'assess:pupils'], ['check CMS', 'assess:csm'], ['distal pulse and sensation', 'assess:csm'],
  ['check blood sugar', 'assess:bgl'], ['glucose please', 'assess:bgl'], ['is the gag reflex intact', 'assess:gag'], ['head-to-toe assessment', 'assess:head_to_toe'], ['look at the wound', 'assess:wound'],
  ['what seems to be the problem today', 'ask:chief_complaint'], ['why did you call us', 'ask:chief_complaint'], ['when did the pain start', 'ask:onset'], ['what makes it worse', 'ask:provocation'],
  ['what does it feel like', 'ask:quality'], ['does the pain radiate', 'ask:region'], ['pain out of 10', 'ask:severity'], ['how long has it hurt', 'ask:time'], ['any other symptoms today', 'ask:symptoms'],
  ['do you have allergies', 'ask:allergies'], ['what medications are you taking', 'ask:medications'], ['any meds', 'ask:medications'], ['any past medical history', 'ask:pmhx'], ['do you have any medical conditions', 'ask:pmhx'],
  ['when did you eat last', 'ask:last_oral'], ['what happened', 'ask:events'], ['how did you get hurt', 'ask:events'], ['when did you last take your puffer', 'ask:last_dose'],
  ['have you taken ibuprofen before', 'ask:prior_nsaid'], ['could you be pregnant', 'ask:pregnancy'], ['are you taking blood thinners', 'ask:blood_thinners'], ['any steroids', 'ask:steroids'],
  ['have you been vomiting', 'ask:vomiting'], ['can you swallow tablets', 'ask:swallow'], ['have you had a fever', 'ask:fever'], ["what's your name sir", 'ask:identity'],
  ['give salbutamol MDI', 'give:salbutamol'], ['ventolin 8 puffs', 'give:salbutamol'], ['give epi', 'give:epinephrine'], ['give dexamethasone', 'give:dexamethasone'],
  ['apply CPAP', 'give:cpap'], ['insert an igel', 'give:sga'], ['give tylenol', 'give:acetaminophen'], ['give advil', 'give:ibuprofen'],
];
