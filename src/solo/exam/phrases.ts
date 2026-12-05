/**
 * Exam mode's phrase bank: ways a student might say each step. Matching compares a line with
 * these after both go through normalize.ts, so shorthand, brand names, filler words and plurals
 * are already taken care of; the bank only needs the distinct ways of saying a thing.
 *
 * No case content: every step here is in the shared catalog that all cases use.
 */
import type { ActionId, AssessmentId, QuestionId } from '../../cases/catalog';
import type { ItemId } from '../../cases/directives';

export type IntentKey = `do:${ActionId}` | `assess:${AssessmentId}` | `ask:${QuestionId}` | `give:${ItemId}`;

export const PHRASES: Partial<Record<IntentKey, string[]>> = {
  // ---------- monitor and arrest ----------
  'do:pads': ['apply the pads', 'put the defib pads on', 'pads on', 'attach the AED', 'hook up the defibrillator', 'place defib pads on the chest', 'apply AED pads', 'get the AED on'],
  'do:leads': ['attach the leads', '3 lead', 'put her on the monitor', 'hook up the cardiac monitor', 'ECG', 'stick the electrodes on', 'apply the 4 lead', 'connect the ECG'],
  'do:spo2_probe': ['put the pulse ox on', 'sats probe on', 'check her sats', 'SpO2', 'oxygen saturation', 'pulse oximeter on the finger', 'what are the sats', 'apply sat probe'],
  'do:bp_cuff': ['take a blood pressure', 'BP', 'put the cuff on', 'get a set of vitals', 'check her blood pressure', 'NIBP', 'manual BP', 'cycle a BP', 'vitals'],
  'do:etco2_line': ['put on end tidal', 'ETCO2', 'nasal capno', 'connect capnography', 'hook up the capnography line', 'attach EtCO2 to the BVM'],
  'do:temp_probe': ['take a temperature', 'temp', 'check his temp', 'thermometer', 'does he have a temperature', 'tympanic temp'],
  'do:analyze': ['analyze', 'analyse the rhythm', 'press analyze', 'let the AED analyze', 'stand clear for analysis', 'check the rhythm'],
  'do:shock': ['shock', 'deliver the shock', 'everyone clear, shocking', 'press shock', 'defibrillate', 'shock the patient', 'clear, shock delivered'],
  'do:cpr_start': ['start CPR', 'begin compressions', 'start chest compressions', 'compressions', 'resume CPR', 'continue compressions', 'CPR', 'push on the chest', 'get on the chest', 'start pushing hard and fast'],
  'do:cpr_stop': ['stop CPR', 'hold compressions', 'pause compressions', 'stop compressions', 'hands off the chest', 'everyone off the patient'],
  'do:switch_compressor': ['switch compressors', 'swap on compressions', 'change compressors', 'trade off compressions', 'your turn on compressions', 'switch roles', 'switch out on compressions', 'take over compressions'],
  // ---------- airway and breathing ----------
  'do:position': ['position the patient', 'sit her up', 'put him in the recovery position', 'tripod position', 'position of comfort', 'head tilt chin lift', 'jaw thrust', 'open the airway', 'lay him flat', 'semi fowlers', 'sit up', 'tilt the head back', 'lift the chin'],
  'do:suction': ['suction', 'suction the airway', 'suction the mouth', 'clear the vomit with suction', 'yankauer', 'suction out the secretions'],
  'do:clear_fbao': ['clear the obstruction', 'remove the foreign body', 'abdominal thrusts', 'back blows', 'heimlich', 'chest thrusts', 'use Magill forceps', 'clear the airway obstruction', 'get the food out', 'finger sweep the object'],
  'do:opa': ['insert an OPA', 'put in an oral airway', 'oropharyngeal airway', 'size and insert OPA', 'OPA', 'guedel airway'],
  'do:npa': ['insert an NPA', 'nasal airway', 'nasopharyngeal airway', 'NPA in the right nostril', 'NPA', 'nasal trumpet'],
  'do:pocket_mask': ['pocket mask', 'ventilate with a pocket mask', 'mouth to mask', 'rescue breaths with a pocket mask', 'give breaths with the pocket mask', 'pocket mask ventilations'],
  'do:bvm': ['BVM', 'bag the patient', 'start bagging', 'assist ventilations with the BVM', 'ventilate with BVM', 'bag valve mask ventilations', 'assist breathing with the bag', 'give rescue breaths', 'ventilate the patient', 'breaths with BVM at 10 a minute', 'breaths with the BVM', 'BVM with oxygen', 'BVM with O2 at 15', 'bag with oxygen attached', 'BVM hooked up to oxygen'],
  'do:o2_nc': ['nasal cannula', 'oxygen by nasal prongs', 'NC at 2 litres', 'put on a nasal cannula', 'low flow oxygen', 'O2 via NC', 'apply oxygen by nasal cannula', 'put her on oxygen by nasal cannula'],
  'do:o2': ['oxygen', 'O2', 'give O2', 'put her on oxygen', 'apply oxygen', 'start oxygen', 'set up the oxygen', 'oxygen on', 'apply oxygen at 15 litres'],
  'do:o2_sfm': ['simple face mask', 'simple mask', 'face mask', 'SFM', 'oxygen by simple face mask', 'simple face mask at 8 litres', 'put on a simple face mask', 'O2 via simple mask'],
  'do:o2_nrb': ['non rebreather', 'NRB at 15', 'high flow oxygen', 'oxygen by non rebreather mask', 'NRB', 'apply oxygen by non rebreather', 'put her on oxygen by NRB'],
  'do:o2_stop': ['stop the oxygen', 'take the oxygen off', 'remove the NRB', 'turn off the O2', 'discontinue oxygen', 'take the oxygen off'],
  'do:coach_breathing': ['coach her breathing', 'slow your breathing down', 'breathe with me', 'coached breathing', 'calm her down and slow her breathing', 'breathe in through your nose', 'reassure and coach breathing', 'take slow deep breaths', 'breathe slowly'],
  'do:cpap_pressure': ['increase the CPAP', 'turn the CPAP up', 'titrate the CPAP', 'raise the CPAP pressure', 'decrease the CPAP', 'turn the CPAP down', 'change CPAP pressure', 'increase CPAP pressure', 'decrease CPAP pressure'],
  'do:cpap_off': ['take the CPAP off', 'remove CPAP', 'stop the CPAP', 'discontinue CPAP'],
  // ---------- bleeding and trauma ----------
  'do:direct_pressure': ['direct pressure', 'apply pressure to the wound', 'hold pressure', 'press on the bleed', 'pack the wound and hold pressure', 'put pressure on it', 'apply a pressure dressing', 'bandage the wound', 'press on the wound', 'firm pressure'],
  'do:hemostatic': ['hemostatic dressing', 'pack with hemostatic gauze', 'quick clot', 'combat gauze', 'pack the wound with hemostatic'],
  'do:tourniquet': ['tourniquet', 'apply a tourniquet', 'TQ high and tight', 'put a tourniquet on the leg', 'CAT tourniquet', 'tourniquet above the wound'],
  'do:stabilize_object': ['stabilize the impaled object', 'secure the object in place', 'do not remove the object, bulky dressing around it', 'stabilise the knife', 'pad around the impaled object', 'leave the object in and secure it', 'stabilize the object', 'secure the object'],
  'do:moist_dressing': ['moist sterile dressing', 'cover the organs with a wet dressing', 'saline soaked dressing', 'cover the evisceration', 'moist dressing over the bowel'],
  'do:eye_shield': ['eye shield', 'cover the eye', 'protect the eye with a cup', 'shield both eyes', 'patch the eye'],
  'do:splint': ['splint', 'splint the arm', 'immobilize the fracture', 'sling and swathe', 'splint the wrist', 'traction splint', 'SAM splint', 'immobilise the joint above and below', 'splint in the position found', 'immobilize the limb'],
  'do:smr': ['spinal motion restriction', 'c spine', 'manual c-spine', 'hold c-spine', 'collar', 'put a c collar on', 'backboard', 'immobilize the spine', 'scoop stretcher', 'maintain inline stabilization'],
  // ---------- calls and transport ----------
  'do:backup': ['call for backup', 'call ALS', 'request paramedics', 'call 911', 'get another unit', 'call for help', 'request fire', 'radio for backup', 'activate EMS'],
  'do:transport': ['transport', 'load and go', 'package and transport', 'load the patient', 'move to the ambulance', 'get her on the stretcher', 'transport priority', 'rapid transport', 'en route', 'urgent transport', 'go to the hospital'],
  'do:introduce': ['introduce myself', 'I introduce myself to the patient', 'introduce myself and my partner', 'hi my name is', "we're the paramedics", 'introductions'],
  'do:notify': ['notify the hospital', 'patch to the hospital', 'call ahead to the ER', 'give a report to the receiving', 'pre alert the trauma team', 'radio the base hospital', 'patch', 'call the hospital', 'heads up to the hospital'],
  // ---------- exam ----------
  'assess:scene': ['scene safety', 'is the scene safe', 'BSI', 'scene size up', 'gloves on', 'look around the scene', 'any hazards', 'mechanism of injury', 'how many patients', 'PPE', 'what do I see when I arrive'],
  'assess:bystanders': ['bystanders', 'any bystanders', 'is anyone else here', 'who is here with the patient', 'any witnesses', 'who is on scene', 'is anyone with him'],
  'assess:loa': ['level of consciousness', 'LOA', 'AVPU', 'is he alert', 'is she responsive', 'check responsiveness', 'are you okay can you hear me', 'oriented times 4', 'is he awake', 'mental status', 'tap and shout', 'does she respond to voice'],
  'assess:gcs': ['GCS', 'glasgow coma scale', 'what is his GCS', 'eyes verbal motor', 'calculate GCS'],
  'assess:airway': ['check the airway', 'airway', 'is the airway clear', 'look in the mouth', 'is the airway patent', 'open the mouth and look', 'anything in the mouth', 'is he talking in full sentences', 'look at the airway', 'check for an obstruction', 'is the airway open'],
  'assess:breathing': ['check breathing', 'breathing', 'is he breathing', 'look listen and feel', 'resp rate', 'count respirations', 'work of breathing', 'chest rise', 'how is she breathing', 'rate and depth of breathing', 'breathing adequate'],
  'assess:auscultate': ['listen to the lungs', 'auscultate', 'lung sounds', 'breath sounds', 'listen to the chest', 'listen with my stethoscope', 'air entry', 'any wheezes', 'crackles', 'listen to both sides of the chest'],
  'assess:pulse': ['check a pulse', 'pulse', 'carotid pulse', 'radial pulse', 'heart rate', 'does he have a pulse', 'feel for a pulse', 'pulse rate and quality', 'check circulation'],
  'assess:skin': ['skin', 'skin colour', 'skin condition', 'is she pale', 'skin colour temperature and condition', 'is he diaphoretic', 'cyanosis', 'feel the skin', 'skin signs', 'clammy', 'skin signs', 'is he sweaty or pale'],
  'assess:shock': ['shock assessment', 'check for signs of shock', 'assess for shock', 'perfusion assessment', 'is he going into shock', 'check perfusion'],
  'assess:life_threats': ['rapid body survey', 'rapid body check', 'life threat assessment', 'check for life threats', 'any life threats', 'blood sweep', 'quick body sweep for life threats', 'rapid primary survey', 'check for life threatening bleeding', 'look for major bleeds'],
  'assess:pupils': ['pupils', 'check pupils', 'PEARL', 'pupils equal and reactive', 'shine a light in his eyes', 'pen light'],
  'assess:csm': ['CSM', 'check circulation sensation and motor', 'distal pulses', 'can you feel me touching your foot', 'wiggle your toes', 'cap refill', 'check CMS distal to the injury', 'neurovascular check'],
  'assess:bgl': ['blood sugar', 'BGL', 'check glucose', 'glucometer', 'finger poke for sugar', 'check her blood glucose', 'CBG'],
  'assess:gag': ['gag reflex', 'check for a gag reflex', 'does he have a gag', 'test the gag', 'is the gag intact'],
  'assess:head_to_toe': ['head to toe', 'secondary survey', 'rapid trauma assessment', 'full body check', 'DCAP BTLS', 'check him over head to toe', 'examine the whole body', 'look for other injuries', 'physical exam'],
  'assess:wound': ['look at the wound', 'inspect the injury', 'expose the wound', 'check the laceration', 'look at the bleeding', 'expose and examine the injury', 'where is the bleeding coming from', 'cut the pants and look', 'look at the arm', 'look at the injury', 'see the wound'],
  // ---------- history ----------
  'ask:chief_complaint': ["what's wrong", 'what is going on today', 'chief complaint', 'what seems to be the problem', 'what brings us here', 'what happened today', 'how are you feeling', 'what is bothering you', 'what made you call today', "what's the problem today", 'what can we do for you'],
  'ask:onset': ['when did it start', 'onset', 'what were you doing when it started', 'did it come on suddenly or gradually', 'how did it begin', 'when did this begin', 'sudden onset', 'what time did it start'],
  'ask:provocation': ['what makes it better or worse', 'provocation', 'does anything make it better', 'does anything make it worse', 'does it hurt when you breathe in', 'palliation', 'does moving make it worse', 'does anything help', 'what helps'],
  'ask:quality': ['what does it feel like', 'describe the pain', 'is it sharp or dull', 'quality of the pain', 'crushing or stabbing', 'what kind of pain is it', 'how would you describe the pain'],
  'ask:region': ['where does it hurt', 'does it radiate', 'show me where the pain is', 'region and radiation', 'does the pain go anywhere', 'point to where it hurts', 'location of the pain', 'where is the pain'],
  'ask:severity': ['how bad is the pain out of 10', 'severity', 'rate your pain from 0 to 10', 'pain scale', 'on a scale of 1 to 10', 'how severe is it'],
  'ask:time': ['how long has it been going on', 'duration', 'how long has this lasted', 'has it been constant', 'is it constant or does it come and go', 'how long have you had it'],
  'ask:pain': ['pain', 'any pain', 'are you in pain', 'do you have any pain', 'does anything hurt', 'are you hurting', 'anything hurting', 'do you have pain anywhere', 'is there any pain'],
  'ask:symptoms': ['any other symptoms', 'signs and symptoms', 'are you short of breath', 'any nausea', 'any dizziness', 'anything else going on', 'chest pain', 'any other complaints', 'do you feel sick', 'any shortness of breath', 'anything else bothering you'],
  'ask:allergies': ['allergies', 'do you have any allergies', 'allergic to anything', 'any drug allergies', 'are you allergic to any medications', 'NKDA'],
  'ask:medications': ['medications', 'what medications do you take', 'do you take any meds', 'are you on any medications', 'any prescriptions', 'what pills do you take', 'medication list', 'do you have your meds with you', 'what do you take daily', 'what do you take every day'],
  'ask:pmhx': ['past medical history', 'any medical history', 'medical conditions', 'any health problems', 'do you have asthma', 'history of heart problems', 'have you been diagnosed with anything', 'PMHx', 'previous illnesses', 'does she have any conditions', 'asthma or COPD', 'heart problems', 'lung problems', 'diabetes'],
  'ask:last_oral': ['last oral intake', 'when did you last eat', 'last meal', 'when did you last have anything to eat or drink', 'have you eaten today', 'last thing you ate', 'last oral', 'last eaten', 'anything to eat or drink'],
  'ask:events': ['events leading up', 'what happened', 'what were you doing before this', 'how did this happen', 'tell me what happened', 'what led up to this', 'did you fall', 'what happened before'],
  'ask:last_dose': ['when was your last dose', 'when did you last take it', 'last dose', 'when did you last take your medication', 'have you taken anything for it today', 'when did you last use your puffer', 'how long ago did you take it', 'last time you took it'],
  'ask:prior_nsaid': ['have you taken ibuprofen before', 'ever had advil before', 'have you taken an NSAID before', 'have you had anti-inflammatories before', 'any reaction to ibuprofen in the past', 'tolerated ibuprofen before'],
  'ask:pregnancy': ['are you pregnant', 'could you be pregnant', 'any chance of pregnancy', 'pregnancy', 'last menstrual period', 'are you expecting'],
  'ask:blood_thinners': ['are you on blood thinners', 'blood thinners', 'anticoagulants', 'do you take warfarin', 'do you take anything to thin your blood'],
  'ask:steroids': ['are you on steroids', 'steroids', 'do you take prednisone', 'any steroid medication', 'have you had steroids recently'],
  'ask:vomiting': ['any vomiting', 'have you thrown up', 'are you nauseous or vomiting', 'have you been sick to your stomach', 'vomit', 'throwing up'],
  'ask:swallow': ['can you swallow pills', 'are you able to swallow', 'any trouble swallowing', 'can you take something by mouth', 'swallow'],
  'ask:fever': ['any fever', 'have you had a fever', 'have you felt hot or had chills', 'chills', 'have you been feverish'],
  'ask:identity': ["what's your name", 'name and date of birth', 'what is your date of birth', 'can you tell me your name', 'confirm identity', 'who are you', 'how old are you'],
  // ---------- directive items (always open the Directive check) ----------
  'give:salbutamol': ['give salbutamol', 'salbutamol', 'ventolin', '8 puffs of salbutamol', 'salbutamol MDI', 'nebulized salbutamol', 'give her puffer', 'administer salbutamol', 'albuterol neb', 'help her with her inhaler', 'salbutamol neb'],
  'give:epinephrine': ['give epinephrine', 'epi IM', 'epinephrine', 'adrenaline', 'epi pen', 'IM epinephrine 0.5 mg', 'administer epi'],
  'give:dexamethasone': ['give dexamethasone', 'dexamethasone', 'dex', 'decadron', 'give a steroid', 'dexamethasone 8 mg PO', 'administer dex'],
  'give:cpap': ['CPAP', 'apply CPAP', 'put her on CPAP', 'start CPAP at 5', 'set up CPAP', 'continuous positive airway pressure', 'CPAP mask on', "let's start CPAP"],
  'give:sga': ['insert an i-gel', 'supraglottic airway', 'SGA', 'king airway', 'put in an i-gel', 'place an advanced airway', 'LMA', 'insert supraglottic'],
  'give:acetaminophen': ['give acetaminophen', 'tylenol', 'acetaminophen', 'acetaminophen 1000 mg', 'paracetamol', 'administer tylenol'],
  'give:ibuprofen': ['give ibuprofen', 'advil', 'ibuprofen', 'ibuprofen 400 mg', 'motrin', 'administer ibuprofen'],
};
