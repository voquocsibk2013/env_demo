import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { idbGet, idbSet, idbAvailable } from "./storage";


// ── Constants ─────────────────────────────────────────────────────────────────
const PHASES        = ["Engineering","Procurement","Construction","Installation","Commissioning","Operations & Maintenance","Decommissioning"];
const CONDITIONS    = ["Normal","Abnormal","Emergency"];
const SENSITIVITIES = ["High","Medium","Low"];
const SCALES        = ["Global","Regional","Local"];
const DURATIONS     = ["Permanent (>10yr)","Long-term (1-10yr)","Temporary (<1yr)"];
const PROJ_TYPES    = ["Offshore O&G","Onshore Infrastructure","Industrial / Process"];
const STATUSES      = ["Action","Info"];
const OPP_TYPES     = ["Resource Efficiency","Circular Economy","Low-Carbon Technology","Nature-Based Solutions","Green Finance & Taxonomy","New Business / Market","Reputational / SLO","Climate Resilience","Regulatory Incentive","Biodiversity Net Gain"];
const OPP_STATUSES  = [];
const STORAGE_KEY   = "env-toolkit-v4";

// ── EPCIC stages ──────────────────────────────────────────────────────────────
const EPCIC_STAGES = [
  { code:"E",  label:"Engineering",              sub:"FEED & detail design" },
  { code:"P",  label:"Procurement",              sub:"Materials, chemicals, logistics" },
  { code:"C",  label:"Construction",             sub:"Civil, structural, mechanical" },
  { code:"I",  label:"Installation",             sub:"Offshore & marine operations" },
  { code:"C2", label:"Commissioning",            sub:"Pre-comm, start-up, first fill" },
  { code:"OM", label:"Operations & Maintenance", sub:"Beyond EPCIC" },
  { code:"D",  label:"Decommissioning",          sub:"Removal & reinstatement" },
];
const PHASE_MAP = { E:"Concept / FEED", P:"Construction", C:"Construction", I:"Operations", C2:"Commissioning", OM:"Operations", D:"Decommissioning" };
const COND_MAP  = { E:"Normal", P:"Normal", C:"Normal", I:"Normal", C2:"Abnormal", OM:"Normal", D:"Normal" };

// ── Guide words — Risks ───────────────────────────────────────────────────────
const GW_RISK = {
  E:[
    { cat:"Site selection & footprint", color:"teal", items:[
      { kw:"Habitat sensitivity",          q:"Are there designated areas (Natura 2000, RAMSAR, seabed habitats) within or adjacent to the project footprint?",               aspect:"Land use change / habitat loss",                          area:"Site selection" },
      { kw:"Drainage & hydrology",         q:"How will the site layout affect natural drainage paths, catchments, or groundwater recharge zones?",                          aspect:"Alteration of surface water drainage",                    area:"Site & drainage design" },
      { kw:"Floodplain encroachment",      q:"Is any part of the facility sited within a 100-year or 200-year floodplain?",                                                  aspect:"Increased flood risk to third parties",                   area:"Site selection" },
      { kw:"Cultural heritage",            q:"Has a desk-based heritage assessment been completed? Are there known or probable buried assets within the development zone?", aspect:"Disturbance to buried archaeological remains",            area:"Site selection" },
      { kw:"Visual impact",                q:"Will the installation be visible from a national park, scenic area, or sensitive receptor?",                                  aspect:"Visual intrusion / landscape character change",           area:"Layout design" },
    ]},
    { cat:"Material & process design", color:"purple", items:[
      { kw:"Hazardous substance inventory",q:"What chemical inventory is required? Are there substitution opportunities for CMR or PBT substances?",                         aspect:"Use of hazardous chemicals - spill / release risk",        area:"Process design" },
      { kw:"Energy efficiency",            q:"What is the estimated energy intensity (kWh/tonne product)? Have low-energy alternatives been assessed at FEED?",             aspect:"GHG emissions from facility energy use",                  area:"Process design" },
      { kw:"Fugitive emissions",           q:"Which process streams have the highest fugitive VOC / methane potential? Is LDAR designed in from the start?",                aspect:"Fugitive VOC / methane emissions to atmosphere",          area:"Process design" },
      { kw:"Produced water design",        q:"What is the estimated produced water volume, composition and treatment route? Is zero liquid discharge achievable?",          aspect:"Produced water discharge to sea / ground",                area:"Process design" },
      { kw:"Noise at boundaries",          q:"Have boundary noise limits (Forurensningsloven, NORSOK S-002) been mapped at FEED stage?",                                    aspect:"Noise exceeding boundary / community limits",             area:"Engineering design" },
      { kw:"Waste hierarchy",              q:"Has a waste minimisation assessment been carried out? Are waste streams designed for recyclability (EU WFD)?",                aspect:"Waste generation - construction and operational",         area:"Engineering design" },
    ]},
    { cat:"Emissions & discharge design", color:"amber", items:[
      { kw:"Stack emissions",              q:"What combustion stacks are included? Have dispersion modelling inputs been set against IED / Forurensningsloven limits?",     aspect:"Air emissions - NOx, SO2, PM, CO from combustion",        area:"Engineering design" },
      { kw:"Thermal discharge",            q:"If cooling water is used, what is the delta-T at discharge? Has a thermal plume model been run?",                             aspect:"Thermal pollution of receiving waterbody",                area:"Process design" },
      { kw:"Stormwater quality",           q:"What contaminants could be in stormwater runoff from process areas, laydown yards, or access roads?",                        aspect:"Contaminated stormwater runoff to watercourse / sea",     area:"Drainage design" },
    ]},
  ],
  P:[
    { cat:"Chemical & substance procurement", color:"red", items:[
      { kw:"REACH compliance",              q:"Are all procured chemicals registered under REACH? Have SVHCs been screened out of the vendor list?",                        aspect:"Introduction of SVHC chemicals to site",                  area:"Procurement" },
      { kw:"Biocide use",                   q:"Are biocides specified? Are they approved under EU BPR and OSPAR PLONOR lists?",                                             aspect:"Biocide discharge - toxicity to marine organisms",         area:"Chemical procurement" },
      { kw:"Refrigerants & blowing agents", q:"What refrigerants are in HVAC / process equipment? Are high-GWP F-gases being used?",                                       aspect:"Release of high-GWP refrigerants / F-gases",              area:"Equipment procurement" },
      { kw:"Asbestos-containing materials", q:"Has a blanket prohibition on ACM been specified in procurement documents? Is the supply chain verified?",                   aspect:"Asbestos introduction to site via procured goods",         area:"Procurement" },
      { kw:"Invasive species via equipment",q:"Could imported plant, aggregate or equipment introduce invasive species or aquatic organisms?",                             aspect:"Introduction of non-native / invasive species",           area:"Procurement" },
    ]},
    { cat:"Transport & logistics", color:"teal", items:[
      { kw:"Abnormal loads",                q:"What abnormal loads are required? What route restrictions and community notifications are needed?",                          aspect:"Road traffic impacts - noise, dust, community disruption", area:"Logistics" },
      { kw:"Marine transport emissions",    q:"Are vessels / barges used for procurement? Are IMO Tier III engines / scrubbers specified?",                                aspect:"Vessel exhaust - NOx, SOx, PM (MARPOL Annex VI)",         area:"Marine logistics" },
      { kw:"Port operations",               q:"What environmental controls are specified at port laydown areas? Spill kits, waste reception, stormwater controls?",        aspect:"Spills and waste from port / marshalling operations",     area:"Logistics" },
    ]},
    { cat:"Packaging & material waste", color:"gray", items:[
      { kw:"Packaging waste volumes",       q:"What is the estimated packaging volume from deliveries? Is a take-back or minimisation requirement in the contract?",        aspect:"Waste - packaging (plastics, timber, metal)",              area:"Procurement" },
      { kw:"Offcuts & material surplus",    q:"What is the estimated surplus / scrap from fabricated items? Is there a contract requirement for reuse or recycling?",      aspect:"Solid waste - fabrication offcuts and surplus",            area:"Procurement" },
    ]},
  ],
  C:[
    { cat:"Ground disturbance & earthworks", color:"amber", items:[
      { kw:"Bulk excavation",               q:"What volumes of cut/fill? Is there contaminated land risk? What is the waste classification route for excavated material?",  aspect:"Excavation of contaminated / hazardous ground material",  area:"Earthworks" },
      { kw:"Dust generation",               q:"What are the nearest dust-sensitive receptors? What PM10 suppression measures and trigger action levels are proposed?",      aspect:"Fugitive dust (PM10/PM2.5) - nuisance & human health",    area:"Earthworks" },
      { kw:"Ground vibration",              q:"Are there vibration-sensitive structures or receptors within 100m of piling / blasting operations?",                        aspect:"Ground-borne vibration - structural damage / amenity",    area:"Piling / foundation works" },
      { kw:"Soil erosion & sediment",       q:"What is the rainfall erosivity and slope risk? Are silt fences, settlement ponds and topsoil bunds designed in?",           aspect:"Sediment runoff to watercourse during earthworks",        area:"Earthworks" },
      { kw:"Dewatering",                    q:"What groundwater depths are anticipated? Where will dewatering discharge go? What are the SS / contaminant limits?",         aspect:"Contaminated dewatering discharge to surface water",      area:"Earthworks / foundations" },
    ]},
    { cat:"Ecology & habitat", color:"green", items:[
      { kw:"Vegetation clearance",          q:"Pre-clearance habitat survey status? Nesting birds, protected plants, or invertebrate features requiring seasonal constraints?", aspect:"Loss or disturbance of protected / priority habitats", area:"Site preparation" },
      { kw:"Invasive plant species",        q:"Are Japanese knotweed, Himalayan balsam or other invasive species present? Is a management plan in place?",                 aspect:"Spread of invasive plant species via earthworks",         area:"Site preparation" },
      { kw:"Ecological connectivity",       q:"Will construction sever wildlife corridors (hedgerows, streams, woodland edges)? Are underpasses specified?",                aspect:"Severance of wildlife corridors",                         area:"Construction layout" },
    ]},
    { cat:"Water & drainage", color:"blue", items:[
      { kw:"Concrete washout",              q:"Where will concrete washout occur? What containment prevents alkaline washout water (pH 11-13) entering watercourses?",      aspect:"Alkaline concrete washwater discharge to watercourse",    area:"Concrete / civil works" },
      { kw:"Fuel & chemical storage",       q:"Are bunded storage areas designed to 110% capacity? What secondary containment and inspection regime is in place?",         aspect:"Hydrocarbon / chemical spill from storage to ground/water",area:"Construction compound" },
      { kw:"Welfare facilities",            q:"What is the sewage / grey water treatment route for construction welfare facilities? Is consent required?",                 aspect:"Untreated sewage discharge from construction welfare",    area:"Construction compound" },
    ]},
    { cat:"Air, noise & light", color:"gray", items:[
      { kw:"Construction noise",            q:"Dominant noise sources (piling, generators, pumps)? Hours of operation and community notification protocols?",               aspect:"Construction noise - community amenity impact",           area:"Construction activities" },
      { kw:"Diesel plant emissions",        q:"Fleet composition (Stage V compliant?), operating hours and total NOx/PM load estimate?",                                   aspect:"Diesel plant exhaust - NOx, PM to air",                   area:"Construction plant" },
      { kw:"Artificial light at night",     q:"Are there light-sensitive receptors (bat roosts, seabirds, residential)? Is a lighting management plan in place?",          aspect:"Light spill - disturbance to ecology / community",        area:"Construction compound" },
    ]},
  ],
  I:[
    { cat:"Marine operations", color:"blue", items:[
      { kw:"Anchor handling & moorings",    q:"Will anchors be set over cable routes, protected seabed, or sensitive benthic habitats? Pre-lay survey status?",            aspect:"Seabed disturbance from anchor handling / moorings",      area:"Marine operations" },
      { kw:"Heavy lift & crane vessels",    q:"What are the DP / thruster wash footprints? Could propwash disturb sensitive seabed or resuspend contaminants?",           aspect:"Turbidity plume from vessel thruster wash",               area:"Marine operations" },
      { kw:"Subsea pipeline / cable lay",   q:"Pre-lay surveys completed? UXO risk assessed? How is trench spoil managed?",                                                aspect:"Seabed disturbance / habitat loss from trenching",        area:"Pipeline / cable installation" },
      { kw:"Jacket / structure install",    q:"Is pile driving required? What are underwater noise levels (SEL, peak SPL) and marine mammal mitigation protocols?",       aspect:"Underwater noise from piling - marine mammal disturbance", area:"Foundation / jacket installation" },
    ]},
    { cat:"Marine ecology", color:"teal", items:[
      { kw:"Marine mammal protection",      q:"Is a Marine Mammal Mitigation Protocol (MMMP) in place? Are PAM operators required?",                                       aspect:"Disturbance / injury to marine mammals",                  area:"All marine operations" },
      { kw:"Fish spawning & migration",     q:"Are operations scheduled within known spawning or migration windows for cod, herring, or salmon?",                          aspect:"Disturbance to fish spawning / migration routes",         area:"Marine operations scheduling" },
      { kw:"Coral & reef habitats",         q:"Have cold-water coral or reef habitats been surveyed? Is a 500m exclusion zone in place?",                                  aspect:"Physical damage to cold-water coral / reef habitats",     area:"Seabed operations" },
      { kw:"Ballast water",                 q:"Are all vessels compliant with IMO BWM Convention (D-2 standard)? Are discharge records maintained?",                      aspect:"Introduction of invasive species via ballast water",      area:"Vessel operations" },
    ]},
    { cat:"Vessel operations & discharges", color:"amber", items:[
      { kw:"Vessel fuel & lubricants",      q:"Total fuel volume on vessels? Spill response plan for worst-case diesel spill in the operational area?",                    aspect:"Hydrocarbon spill from vessel - marine pollution",         area:"Vessel operations" },
      { kw:"Grey water & sewage at sea",    q:"Are vessels MARPOL Annex IV compliant? What is the 12-nm limit compliance approach for grey water discharge?",             aspect:"Sewage / grey water discharge at sea (MARPOL IV)",        area:"Vessel operations" },
      { kw:"Garbage & plastics at sea",     q:"Is a Garbage Management Plan in place per MARPOL Annex V? How is plastic waste logged and landed?",                        aspect:"Waste / plastic discharge at sea (MARPOL V)",             area:"Vessel operations" },
      { kw:"Air emissions at sea",          q:"Combined SOx/NOx profile of fleet? Is the field within a MARPOL Annex VI ECA (0.1% sulphur zone)?",                        aspect:"Vessel air emissions - SOx, NOx, PM (MARPOL VI)",         area:"Vessel operations" },
    ]},
    { cat:"Emergency response", color:"red", items:[
      { kw:"Dropped objects at sea",        q:"Dropped object risk envelope for lifting over seabed? Are subsea assets, pipelines or cables at risk?",                     aspect:"Dropped object - subsea infrastructure / pollution",      area:"Lifting operations" },
      { kw:"Standby vessel emissions",      q:"On-standby fuel consumption of support vessels? Is slow steaming / hybrid propulsion specified?",                           aspect:"Continuous exhaust from standby vessel operations",       area:"Vessel operations" },
    ]},
  ],
  C2:[
    { cat:"First fill & chemical loading", color:"red", items:[
      { kw:"Hydrotest water",               q:"Source of hydrotest water? Additives (corrosion inhibitors, biocides, O2 scavengers) used and disposal route?",             aspect:"Discharge of hydrotest water with chemical additives",    area:"Commissioning - hydrotest" },
      { kw:"Chemical first fill",           q:"Full inventory for first fill (methanol, MEG, glycol, lube oils)? Volume and containment plan?",                            aspect:"Chemical spill / release during first fill",              area:"Commissioning" },
      { kw:"Preservation fluids",           q:"Are nitrogen blankets, desiccants or VCI films used? What is the waste disposal route?",                                    aspect:"Waste from preservation materials / packaging",           area:"Pre-commissioning" },
      { kw:"Catalyst loading",              q:"Are catalysts loaded during commissioning? Are they classified as hazardous waste if recovered?",                           aspect:"Hazardous dust / spill from catalyst loading",            area:"Commissioning" },
    ]},
    { cat:"Venting, flaring & purging", color:"amber", items:[
      { kw:"Vent gas composition",          q:"Composition of vent gas during nitrogen purging / initial pressurisation? Are VOCs, H2S or CO present?",                   aspect:"Fugitive / intentional VOC / H2S release to atmosphere",  area:"Commissioning - purging" },
      { kw:"Flaring volumes",               q:"Estimated gas volume to be flared during commissioning? Has a flaring consent been obtained?",                              aspect:"GHG emissions from commissioning flaring",                area:"Commissioning - flaring" },
      { kw:"Noise during testing",          q:"Are PSVs or blow-down systems tested? What are peak noise levels and distances to receptors?",                              aspect:"Impulse noise from PSV testing / blowdown",               area:"Commissioning - functional testing" },
    ]},
    { cat:"Drainage & waste streams", color:"blue", items:[
      { kw:"Flush & drain sequences",       q:"What fluids will be drained during flushing? Are they hazardous waste? What is the tanker / disposal route?",               aspect:"Hazardous waste from flush and drain operations",         area:"Commissioning" },
      { kw:"Oily water from start-up",      q:"Oily water volume during initial start-up before treatment systems are fully online?",                                      aspect:"Oily water discharge before treatment systems commissioned",area:"Start-up" },
    ]},
  ],
  OM:[
    { cat:"Routine operations & emissions", color:"teal", items:[
      { kw:"Produced water",                q:"Continuous produced water rate, OiW concentration and discharge point? OSPAR Decision 2001/1 / Forurensningsloven compliance?", aspect:"Produced water discharge - hydrocarbons, chemicals, NORM", area:"Production operations" },
      { kw:"Flare & vent management",       q:"Routine flaring rate (OGMP 2.0 Level 4/5)? Is an LDAR programme in place for fugitive methane?",                            aspect:"Routine flaring and fugitive methane emissions",          area:"Production operations" },
      { kw:"Cooling water discharge",       q:"Cooling water flow rate, delta-T and biocide loading? What is the receiving water body designation?",                       aspect:"Thermal and biocide loading to receiving waterbody",      area:"Utility systems" },
      { kw:"Atmospheric emissions",         q:"Point source emissions (turbines, generators, heaters)? Are they within consented limits?",                                 aspect:"NOx, SOx, PM from combustion sources",                    area:"Production operations" },
    ]},
    { cat:"Maintenance activities", color:"purple", items:[
      { kw:"Tank cleaning",                 q:"Frequency and method for tank cleaning? Sludge classification and disposal route?",                                          aspect:"Oily sludge waste from tank cleaning",                    area:"Maintenance" },
      { kw:"Chemical injection",            q:"Full chemical injection matrix (scale inhibitors, corrosion inhibitors, demulsifiers, biocides)? OSPAR PLONOR listed?",    aspect:"Chemical injection - chronic low-level marine discharge",  area:"Chemical injection systems" },
      { kw:"Painting & surface treatment",  q:"Are VOC-containing paints used in maintenance? Annual solvent emissions vs. consented limits?",                             aspect:"VOC emissions from maintenance painting",                 area:"Maintenance" },
      { kw:"Radioactive sources",           q:"Radioactive sources in process equipment? Inspection, loss prevention and waste management protocol?",                      aspect:"Radioactive source loss / mismanagement",                 area:"Instrumentation maintenance" },
    ]},
    { cat:"Spill & emergency scenarios", color:"red", items:[
      { kw:"Oil spill response",            q:"Worst-case spill volume? Is an OPEP / OSR plan current and exercised?",                                                     aspect:"Major hydrocarbon spill to sea / ground",                 area:"Emergency response" },
      { kw:"Process upset",                 q:"Environmental consequence from loss of containment (LWC, blowout, riser leak)? Has QRA covered environmental receptors?",  aspect:"Large-scale pollution from uncontrolled process release",  area:"Process safety" },
      { kw:"Groundwater protection",        q:"Is there a groundwater monitoring programme (onshore)? What are the trigger levels for spill / leak response?",            aspect:"Hydrocarbon contamination of groundwater",                area:"Facility integrity" },
    ]},
  ],
  D:[
    { cat:"Waste & hazardous material removal", color:"gray", items:[
      { kw:"Asbestos & legacy materials",   q:"Has an asbestos register been completed? Is ACM removal scheduled before structural demolition? Licensed disposal route?",  aspect:"Asbestos fibre release during decommissioning",           area:"Decommissioning" },
      { kw:"NORM",                          q:"NORM inventory in scale, sludge and equipment? Does it exceed the 1 Bq/g threshold requiring regulated disposal?",         aspect:"NORM contamination of waste streams and site",            area:"Decommissioning" },
      { kw:"Subsea structure removal",      q:"Jacket removal full or partial (OSPAR 98/3)? Seabed footprint of cut piles, mattresses and scour protection?",             aspect:"Seabed disturbance and waste from structure removal",     area:"Offshore decommissioning" },
      { kw:"Chemical flushing & pigging",   q:"Chemicals remaining in pipelines / vessels? Flushing fluid composition, volume and disposal route?",                       aspect:"Hazardous flush waste from pipeline decommissioning",     area:"Pipeline decommissioning" },
    ]},
    { cat:"Site restoration", color:"green", items:[
      { kw:"Land contamination survey",     q:"Has a Phase II site investigation been completed? What remediation standard is required?",                                   aspect:"Residual land contamination - soil and groundwater",      area:"Site remediation" },
      { kw:"Habitat reinstatement",         q:"Post-decommissioning land use? Does it require ecological restoration to the pre-disturbance baseline or better?",         aspect:"Failure to restore habitats to pre-disturbance condition",area:"Site reinstatement" },
      { kw:"Concrete demolition waste",     q:"Volume of concrete from demolition? Can it be processed on-site for aggregate reuse (circular economy)?",                  aspect:"Demolition waste - concrete, steel, mixed waste",         area:"Demolition" },
    ]},
    { cat:"Emissions during decommissioning", color:"amber", items:[
      { kw:"Gas blowdown",                  q:"Gas held in system at cessation? Blowdown volume, composition and GHG equivalent?",                                         aspect:"GHG release from system blowdown at cessation",           area:"Decommissioning" },
      { kw:"Demolition dust",               q:"Dust-generating demolition activities and nearest receptors? Is wet demolition or misting required?",                       aspect:"Dust from structure demolition - PM10/PM2.5",             area:"Demolition" },
      { kw:"Torch cutting / hot work",      q:"Fume types from torch-cutting painted steelwork (lead, zinc, cadmium)? PPE and air monitoring required?",                  aspect:"Toxic fumes from hot work on coated structures",          area:"Demolition" },
    ]},
  ],
};

// ── Guide words — Opportunities ───────────────────────────────────────────────
const GW_OPP = {
  E:[
    { cat:"Design for circularity", color:"teal", items:[
      { kw:"Modular / demountable design",  q:"Can structural elements, modules or equipment be designed for disassembly and reuse at end of project life?",               opp:"Circular economy - design for disassembly and reuse", type:"Circular Economy",           area:"Engineering design" },
      { kw:"Material efficiency at FEED",   q:"Can material volumes be reduced through optimised structural design, shared infrastructure, or prefabrication?",            opp:"Resource efficiency - material reduction at source", type:"Resource Efficiency",            area:"Engineering design" },
      { kw:"Renewable energy integration",  q:"Is there scope to integrate solar, wind or waste-heat recovery into the facility design at FEED stage?",                    opp:"Low-carbon technology - on-site renewable energy generation", type:"Low-Carbon Technology",   area:"Process design" },
      { kw:"Heat recovery / WHR",           q:"Are there process streams with significant waste heat that could be captured for power generation or heating?",             opp:"Resource efficiency - waste heat recovery", type:"Resource Efficiency",                     area:"Process design" },
    ]},
    { cat:"Nature & biodiversity by design", color:"green", items:[
      { kw:"Biodiversity net gain target",  q:"Can the facility deliver measurable BNG - green roofs, habitat corridors, artificial reefs?",                               opp:"Biodiversity net gain - habitat creation or enhancement", type:"Biodiversity Net Gain",       area:"Site design" },
      { kw:"Nature-based drainage",         q:"Can SuDS, wetlands or bioswales replace hard engineered drainage?",                                                         opp:"Nature-based solutions - SuDS and natural flood management", type:"Nature-Based Solutions",    area:"Drainage design" },
    ]},
    { cat:"Green finance & taxonomy", color:"purple", items:[
      { kw:"EU Taxonomy alignment at FEED", q:"Which activities in the design qualify as substantially contributing to climate mitigation under EU Taxonomy?",             opp:"Green Finance & Taxonomy - EU Taxonomy-aligned project elements", type:"Green Finance & Taxonomy",area:"Engineering design" },
      { kw:"Green bonds / SLL finance",     q:"Can project finance be structured as green bonds or sustainability-linked loans tied to environmental KPI targets?",        opp:"Green Finance & Taxonomy - green bond or sustainability-linked loan", type:"Green Finance & Taxonomy", area:"Project finance" },
    ]},
  ],
  P:[
    { cat:"Sustainable procurement", color:"teal", items:[
      { kw:"Low-carbon materials spec",     q:"Can the procurement spec require EPDs and low-embodied-carbon materials (recycled steel, low-carbon concrete)?",             opp:"Low-carbon technology - low-embodied-carbon materials procurement", type:"Low-Carbon Technology",area:"Procurement" },
      { kw:"Circular supplier requirements",q:"Can suppliers be required to take back packaging, surplus or end-of-life equipment?",                                       opp:"Circular economy - supplier take-back and packaging reduction", type:"Circular Economy",  area:"Procurement" },
    ]},
    { cat:"Supply chain emissions", color:"amber", items:[
      { kw:"Low-emission logistics",        q:"Can low-emission transport (rail, LNG vessels, electric HGVs) be specified in logistics contracts?",                        opp:"Low-carbon technology - low-emission transport in supply chain", type:"Low-Carbon Technology", area:"Logistics" },
      { kw:"Local sourcing",                q:"Can materials and services be sourced locally or regionally to reduce transport emissions and support local economy?",      opp:"Resource efficiency - local sourcing reduces transport GHG", type:"Resource Efficiency",     area:"Procurement" },
    ]},
  ],
  C:[
    { cat:"Waste minimisation & circular economy", color:"teal", items:[
      { kw:"On-site concrete recycling",    q:"Can demolished or surplus concrete be crushed and reused as recycled aggregate on-site?",                                    opp:"Circular economy - on-site concrete aggregate recycling", type:"Circular Economy",       area:"Demolition / civil works" },
      { kw:"Construction waste exchange",   q:"Can surplus materials (timber, steel offcuts, cabling) be offered to a materials exchange or social enterprise?",          opp:"Circular economy - materials exchange / reuse of surplus", type:"Circular Economy",      area:"Construction compound" },
    ]},
    { cat:"Ecology enhancement", color:"green", items:[
      { kw:"Habitat creation during construction",q:"Can topsoil be stored and reused, and habitat features be created as part of the construction scope?",               opp:"Biodiversity net gain - habitat creation during construction", type:"Biodiversity Net Gain",  area:"Site preparation" },
      { kw:"Invasive species eradication",  q:"Can clearance works provide an opportunity to permanently remove invasive plant species from the site?",                    opp:"Biodiversity net gain - invasive species eradication", type:"Biodiversity Net Gain",          area:"Site preparation" },
    ]},
    { cat:"Low-carbon construction", color:"amber", items:[
      { kw:"Stage V / zero-emission plant", q:"Can the construction plant fleet be specified as Stage V diesel or battery / hydrogen electric?",                           opp:"Low-carbon technology - zero-emission construction plant", type:"Low-Carbon Technology",      area:"Construction plant" },
      { kw:"Renewable site power",          q:"Can solar panels, battery storage or grid connections replace diesel generators for site power?",                           opp:"Low-carbon technology - renewable site power during construction", type:"Low-Carbon Technology",area:"Construction compound" },
    ]},
  ],
  I:[
    { cat:"Marine ecology enhancement", color:"teal", items:[
      { kw:"Artificial reef / habitat",     q:"Could jacket legs, scour protection or cable burial create habitat for fish, corals or invertebrates?",                     opp:"Biodiversity net gain - artificial reef / marine habitat creation", type:"Biodiversity Net Gain",area:"Structure installation" },
      { kw:"Marine protected area benefit", q:"Could exclusion zones create de facto MPAs, benefiting fish stocks and biodiversity?",                                      opp:"Nature-based solutions - de facto MPA / marine reserve benefit", type:"Nature-Based Solutions",area:"Marine operations" },
    ]},
    { cat:"Low-carbon vessel operations", color:"green", items:[
      { kw:"Shore power / hybrid vessels",  q:"Can installation vessels use shore power at port, hybrid propulsion or LNG / methanol fuel?",                               opp:"Low-carbon technology - low-emission installation vessels", type:"Low-Carbon Technology",     area:"Vessel operations" },
      { kw:"Voyage optimisation",           q:"Can route planning, weather routing and slow steaming minimise fuel consumption across the campaign?",                      opp:"Resource efficiency - fuel savings from voyage optimisation", type:"Resource Efficiency",   area:"Marine logistics" },
    ]},
    { cat:"Regulatory incentives", color:"purple", items:[
      { kw:"Norwegian O&G incentives",      q:"Are there Norwegian government or Enova grant schemes available for low-carbon offshore installation?",                     opp:"Regulatory incentive - Norwegian Enova / state grant for low-carbon ops", type:"Regulatory Incentive",area:"Project finance" },
    ]},
  ],
  C2:[
    { cat:"Chemical & water efficiency", color:"teal", items:[
      { kw:"Hydrotest water reuse",         q:"Can hydrotest water be reused across multiple systems or treated and re-injected?",                                          opp:"Resource efficiency - hydrotest water recycling", type:"Resource Efficiency",               area:"Commissioning - hydrotest" },
      { kw:"Chemical substitution",         q:"Can less hazardous alternatives replace standard commissioning chemicals?",                                                 opp:"Resource efficiency - hazardous chemical substitution", type:"Resource Efficiency",         area:"Chemical management" },
    ]},
    { cat:"Flaring minimisation", color:"amber", items:[
      { kw:"Gas capture during start-up",   q:"Can commissioning gas be captured for on-site power generation rather than flared?",                                        opp:"Low-carbon technology - gas capture instead of flaring", type:"Low-Carbon Technology",        area:"Commissioning - flaring" },
      { kw:"Cold commissioning priority",   q:"Can the commissioning sequence be optimised to maximise cold commissioning and minimise hot flaring volumes?",              opp:"Resource efficiency - reduced commissioning flare volumes", type:"Resource Efficiency",      area:"Commissioning sequence" },
    ]},
  ],
  OM:[
    { cat:"Operational efficiency & carbon", color:"teal", items:[
      { kw:"Electrification of offshore",   q:"Can gas turbines be replaced or supplemented by grid power or renewable energy to reduce operational emissions?",           opp:"Low-carbon technology - offshore electrification / power from shore", type:"Low-Carbon Technology",area:"Power systems" },
      { kw:"CCUS opportunity",              q:"Is there scope to capture and store CO2 from process operations, contributing to Norwegian CCS targets?",                  opp:"Low-carbon technology - carbon capture, utilisation and storage", type:"Low-Carbon Technology",area:"Process design" },
      { kw:"Methane monetisation",          q:"Can vented or flared methane be recovered and sold, generating revenue while reducing GHG emissions?",                      opp:"Resource efficiency - methane recovery and monetisation", type:"Resource Efficiency",       area:"Production operations" },
      { kw:"Produced water as a resource",  q:"Can treated produced water be beneficially reused for injection, dust suppression or other uses?",                         opp:"Circular economy - produced water beneficial reuse", type:"Circular Economy",            area:"Water treatment" },
    ]},
    { cat:"Sustainability reporting", color:"purple", items:[
      { kw:"CSRD / ESRS reporting",         q:"Can environmental KPI data be structured to directly support CSRD ESRS E1-E5 mandatory disclosures?",                        opp:"Reputational / SLO - CSRD / ESRS reporting-ready KPI framework", type:"Reputational / SLO",area:"Sustainability reporting" },
      { kw:"SBTi / net zero alignment",     q:"Can emission reduction measures be aligned with Science Based Targets (SBTi) to support net-zero commitments?",             opp:"Reputational / SLO - SBTi / net-zero target alignment", type:"Reputational / SLO",         area:"GHG management" },
    ]},
    { cat:"Climate resilience", color:"amber", items:[
      { kw:"Climate risk assessment",       q:"Has a TCFD-aligned physical climate risk assessment been carried out for 2050+ scenarios?",                                  opp:"Climate resilience - physical climate risk adaptation measures", type:"Climate Resilience", area:"Asset integrity" },
    ]},
  ],
  D:[
    { cat:"Materials recovery & circular economy", color:"teal", items:[
      { kw:"Steel recycling maximisation",  q:"Can all removed steel be sent to high-grade recycling (EAF steelmaking) rather than lower-grade recovery?",                 opp:"Circular economy - high-grade steel recycling from decommissioning", type:"Circular Economy",area:"Decommissioning" },
      { kw:"Equipment refurbishment / reuse",q:"Can equipment, instruments, valves or piping be refurbished and resold rather than scrapped?",                            opp:"Circular economy - equipment reuse and refurbishment", type:"Circular Economy",          area:"Decommissioning" },
      { kw:"Concrete aggregate recovery",   q:"Can demolition concrete be processed for recycled aggregate rather than going to landfill?",                                opp:"Circular economy - recycled aggregate from demolition concrete", type:"Circular Economy", area:"Demolition" },
    ]},
    { cat:"Habitat & legacy benefits", color:"green", items:[
      { kw:"Seabed recovery as positive legacy",q:"Can post-decommissioning seabed surveys document improved benthic communities as a net positive environmental legacy?", opp:"Biodiversity net gain - documented seabed recovery as project legacy", type:"Biodiversity Net Gain",area:"Offshore decommissioning" },
      { kw:"Land restoration to higher standard",q:"Can land reinstatement go beyond pre-disturbance baseline - creating wetlands, meadows or community green space?",  opp:"Biodiversity net gain - land restored to higher ecological standard", type:"Biodiversity Net Gain",area:"Site reinstatement" },
    ]},
    { cat:"Decommissioning finance", color:"purple", items:[
      { kw:"Green decommissioning certification",q:"Are there emerging certification schemes or green bond frameworks for responsible decommissioning?",                   opp:"Green Finance & Taxonomy - green decommissioning certification / finance", type:"Green Finance & Taxonomy",area:"Project finance" },
    ]},
  ],
};

// ── Opportunity scope categories for screening ────────────────────────────────
const OPP_SCOPE1_BUTTONS = [
  { id:"co2",   label:"CO₂",  sub:"Carbon dioxide",          ghgId:"s1_co2",   noxWarn:false },
  { id:"nox",   label:"NOₓ",  sub:"Nitrogen oxides",         ghgId:"s1_nox",   noxWarn:true  },
  { id:"ch4",   label:"CH₄",  sub:"Methane",                 ghgId:"s1_ch4",   noxWarn:false },
  { id:"nmvoc", label:"nmVOC",sub:"Fugitive / process VOCs", ghgId:"s1_nmvoc", noxWarn:false },
  { id:"refrig",label:"GWP gases", sub:"Refrigerants / SF₆", ghgId:"s1_refr",  noxWarn:false },
  { id:"other1",label:"Other", sub:"Other direct emission",  ghgId:"s1_other", noxWarn:false },
];
const OPP_SCOPE2_BUTTONS = [
  { id:"s2_sys",    label:"System / component optimisation",
    sub:"Improve efficiency and reduce energy consumption",
    desc:"Opportunity to reduce indirect GHG emissions through system or component-level optimisation to improve energy efficiency." },
  { id:"s2_layout", label:"Layout, design or location optimisation",
    sub:"Improve operational efficiency and reduce material or maintenance",
    desc:"Opportunity to reduce indirect emissions through design and layout choices that minimise energy demand over the operational lifecycle." },
  { id:"s2_alt",    label:"Alternative resources",
    sub:"Reduce utilities requirements",
    desc:"Opportunity to substitute conventional energy sources with lower-carbon alternatives, reducing Scope 2 indirect emissions." },
];
const OPP_SCOPE3_BUTTONS = [
  { id:"s3_mat",     label:"Material",              sub:"Weight reductions or alternatives",
    desc:"Opportunity to reduce Scope 3 Cat 1 emissions through material selection, weight reduction or substitution with lower-embodied-carbon alternatives." },
  { id:"s3_chem",    label:"Chemicals",             sub:"Substitution or reduction of hazardous / high-impact chemicals",
    desc:"Opportunity to reduce upstream Scope 3 emissions through chemical substitution, dose optimisation or process chemistry changes." },
  { id:"s3_lca",     label:"Lifecycle",             sub:"Whole-life impact reduction",
    desc:"Opportunity to reduce total lifecycle GHG footprint through design decisions that improve end-of-life outcomes." },
  // One row since 19 Nov 2026 (was Re-use and Re-cycle); entries from the old Re-cycle row map here (OPP_BUTTON_ALIAS)
  { id:"s3_reuse",   label:"Re-use / Re-cycle",     sub:"Equipment, component or material re-use; closed-loop recovery",
    desc:"Opportunity to reduce Scope 3 emissions by reusing existing equipment, modules or materials rather than procuring new (Cat 1), and by recycling materials at end of project life (Cat 5/12)." },
  { id:"s3_waste",   label:"Waste evaluation",      sub:"Waste stream characterisation and minimisation",
    desc:"Opportunity to reduce emissions from waste streams through better characterisation, segregation and diversion from landfill." },
  { id:"s3_trans",   label:"Transport",             sub:"Logistics and supply chain optimisation",
    desc:"Opportunity to reduce Scope 3 Cat 4 transport emissions through route, mode or logistics optimisation." },
  { id:"s3_remote",  label:"Remote technology /\nAutomated solutions", sub:"Reduce physical mobilisation and travel",
    desc:"Opportunity to reduce Scope 3 Cat 6 / Cat 9 emissions through remote monitoring, digital twins or automated inspection replacing physical presence." },
];

// Checklist rows that were merged into another: an entry still stored with the old id belongs to the
// merged row (its registered chips, scope and guide words)
const OPP_BUTTON_ALIAS = { s3_recycle:"s3_reuse" };
const oppButtonId = id => OPP_BUTTON_ALIAS[id] || id;

// The three opportunity scopes as Screening lists them: header, line under it, colour (a COLOR_MAP
// key) and buttons. The opportunity form's Category box names the scope with the same header.
const OPP_SCOPES = [
  { key:"Scope 1", title:"Scope 1 — Direct Emissions",      sub:"Emissions directly from project operations", color:"red",  buttons:OPP_SCOPE1_BUTTONS },
  { key:"Scope 2", title:"Scope 2 — Indirect Emissions",    sub:"Energy consumption and purchased utilities", color:"blue", buttons:OPP_SCOPE2_BUTTONS },
  { key:"Scope 3", title:"Scope 3 — Value Chain Emissions", sub:"Upstream and downstream indirect emissions", color:"teal", buttons:OPP_SCOPE3_BUTTONS },
];
// An opportunity's scope: from a scope type ("Scope 2 — …"), else from the Screening button it came
// from; null for an older free type without either. Not from its colour: opportunities made from the
// earlier stage guide words carry their section's colour (teal, green, amber, purple), not a scope's.
function oppScopeOf(o) {
  const t = (o && o.type) || "";
  const id = o && o._screeningId && oppButtonId(o._screeningId);
  return OPP_SCOPES.find(s => t.startsWith(s.key + " "))
      || (id && OPP_SCOPES.find(s => s.buttons.some(b => b.id === id)))
      || null;
}

// The opportunity form's type list, as [value, label] per scope
const OPP_TYPE_GROUPS = [
  { label:"Scope 1 — Direct Emissions", options:[["Scope 1 — CO₂","CO₂ reduction"], ["Scope 1 — NOₓ","NOₓ reduction"],
      ["Scope 1 — CH₄","CH₄ / methane reduction"], ["Scope 1 — GWP gases","GWP gases / refrigerants reduction"],
      ["Scope 1 — Other","Other direct emission reduction"]] },
  { label:"Scope 2 — Indirect Emissions", options:[["Scope 2 — System optimisation","System / component optimisation"],
      ["Scope 2 — Design optimisation","Layout, design or location optimisation"], ["Scope 2 — Alternative resources","Alternative resources"]] },
  { label:"Scope 3 — Value Chain", options:[["Scope 3 — Material","Material"], ["Scope 3 — Chemicals","Chemicals"],
      ["Scope 3 — Lifecycle","Lifecycle"], ["Scope 3 — Re-use / Re-cycle","Re-use / Re-cycle"],
      ["Scope 3 — Waste","Waste evaluation"], ["Scope 3 — Transport","Transport"],
      ["Scope 3 — Remote technology","Remote technology / Automated solutions"]] },
];
const OPP_TYPE_OPTIONS = OPP_TYPE_GROUPS.flatMap(g => g.options);
// The list entry a stored type shows as. Screening writes "<scope> — <button label>", which for four
// buttons is an option's label rather than its value ("Scope 3 — Waste evaluation"); that shows as the
// option. A type from a merged option (Re-use, Re-cycle) shows as the merged one. Any other unlisted
// type (an older free type such as "Low-Carbon Technology") shows as itself.
// Only the display is matched: the stored text changes only when another type is picked.
const OPP_TYPE_ALIAS = { "Scope 3 — Re-use":"Scope 3 — Re-use / Re-cycle", "Scope 3 — Re-cycle":"Scope 3 — Re-use / Re-cycle" };
function oppTypeValue(type) {
  if (!type || OPP_TYPE_OPTIONS.some(([v]) => v === type)) return type || "";
  if (OPP_TYPE_ALIAS[type]) return OPP_TYPE_ALIAS[type];
  const m = /^(Scope [123]) — (.+)$/.exec(type);
  const hit = m && OPP_TYPE_OPTIONS.find(([v, l]) => v.startsWith(m[1] + " ") && l === m[2]);
  return hit ? hit[0] : type;
}

// ── Opportunity guide words, involved disciplines and phase of savings ────────
// Transcribed from the "Sustainability opportunities" sheet of the S-TPL-022 template.
// `buttons` lists the Screening buttons a category explains. Every guide word carries one
// flag per OPP_DISCIPLINES entry (`d`) and one per OPP_SAVING_PHASES entry (`p`): "1" where
// the template has an x. Wording is the template's, with its spelling slips corrected.
// Words marked src:"levers" are not from the template: they summarise "Eight levers across the
// lifecycle" (Table 4.2, supplied 19 Nov 2026; lever number in `lever`). That table gives no
// disciplines or phases, so they carry no d / p and stay out of the Disciplines & phases table.
const OPP_DISCIPLINES   = ["Process","Mechanical","Piping layout","Structural","Electrical","Instrument controls","HVAC","Tech safety","PRE PRB"];
const OPP_SAVING_PHASES = ["Project phase study / execution","Installation & commissioning","Operation & maintenance","End of life / decommissioning"];
const OPP_GUIDE = [
  { id:"og_direct", scope:"Scope 1 — Direct Emissions", category:"Reduction in direct emissions", sub:"", buttons:["co2","nox","ch4","nmvoc","refrig","other1"], words:[
    { t:"e.g. use of flare recovery systems", d:"110000000", p:"0010" },
    { t:"e.g. promote Dry Low Emissions (DLE), scrubbers etc.", d:"110000000", p:"0010" },
    { t:"e.g. reduce combustion processes of turbines, generators etc.", d:"110000000", p:"0010" },
    { t:"e.g. reduced atmospheric venting", d:"110000100", p:"0010" },
    { t:"e.g. reduction in fugitive emissions", d:"111001100", p:"0010" },
    { t:"e.g. right-size temporary generators, heating and lighting, with automatic shutdown", src:"levers", lever:7 },
    { t:"e.g. HVO instead of diesel where combustion cannot be avoided", src:"levers", lever:7 },
    { t:"e.g. electric or hybrid site vehicles and support equipment", src:"levers", lever:8 },
    { t:"other ways to reduce direct emissions?", d:"111001110", p:"0000" },
  ]},
  { id:"og_system", scope:"Scope 2 — Indirect Emissions", category:"System / component optimization", sub:"to improve efficiency and reduce energy consumption", buttons:["s2_sys"], words:[
    { t:"e.g. system re-bundling or design simplification", d:"110010100", p:"1010" },
    { t:"e.g. waste heat recovery", d:"110000000", p:"1010" },
    { t:"e.g. auxiliary system improvements to sealing systems or utilities", d:"011011000", p:"1010" },
    { t:"e.g. switchgear or other electrical components / equipment to reduce heat dissipation", d:"010010000", p:"1010" },
    { t:"e.g. use of Variable Speed Drive (VSD) not Direct Online Starters (DOL)", d:"000010000", p:"1010" },
    { t:"e.g. LED lighting", d:"000010000", p:"1010" },
    { t:"e.g. efficient pumps, motors and heat tracing; lower pressure losses; heat integration", src:"levers", lever:2 },
    { t:"e.g. challenge the energy demand of temporary equipment early", src:"levers", lever:2 },
    { t:"other system component optimization to reduce energy consumption", d:"111111110", p:"0000" },
  ]},
  { id:"og_layout", scope:"Scope 2 — Indirect Emissions", category:"Layout, design or location optimization", sub:"to improve operational efficiency and reduce material or maintenance", buttons:["s2_layout"], words:[
    { t:"e.g. survey for optimized pipe routing including optimal supporting", d:"001000100", p:"1110" },
    { t:"e.g. use standard components from \"Pipe Support Standard Detail\" WI where possible (L-WI-008)", d:"001100000", p:"1100" },
    { t:"e.g. consider modular pipe supports for smaller non critical piping", d:"001100110", p:"1100" },
    { t:"e.g. tech safety fire water system, hydropher tank, pressure control, dead-legs", d:"000000010", p:"1100" },
    { t:"other layout design or location optimization to improve efficiency, reduce material or maintenance", d:"111111110", p:"0000" },
  ]},
  { id:"og_altres", scope:"Scope 2 — Indirect Emissions", category:"Alternative resources", sub:"to reduce utilities requirements", buttons:["s2_alt"], words:[
    { t:"e.g. reduce requirement for fresh water offshore (creation of, or reduced shipping)", d:"110000000", p:"0110" },
    { t:"e.g. reduce energy consumption", d:"111111110", p:"0110" },
    { t:"e.g. reduce requirements for instrument air (creation of, or reduced shipping)", d:"000000000", p:"0110" },
    { t:"e.g. grid connection instead of generators for temporary power", src:"levers", lever:7 },
    { t:"other utility reductions?", d:"111111110", p:"0000" },
  ]},
  { id:"og_material", scope:"Scope 3 — Value Chain Emissions", category:"Material", sub:"weight reductions or alternatives", buttons:["s3_mat"], words:[
    { t:"Additive Manufacturing - 3D printing for parts/repairs/upgrades", eg:["e.g. plugging / covers for electrics or repairs to valves"], d:"011111100", p:"0110" },
    { t:"Sustainable / environmentally friendly material requirements and selection", eg:["e.g. lifetime/lifespan material properties for equipment and piping","e.g. reduced weight and painting / coating, use of GRP, aluminium etc","e.g. use of low carbon concrete in civil construction"], d:"011111110", p:"0101" },
    { t:"simplified solutions to reduce material/weight and / or installation time", eg:["e.g. consider types of passive fire protection"], d:"111111110", p:"1000" },
    { t:"e.g. lower-carbon steel, piping and concrete where specification and market allow", src:"levers", lever:3 },
    { t:"e.g. compare materials on EPD / PCF data and CBAM cost", src:"levers", lever:3 },
    { t:"e.g. engage key suppliers on lower-carbon alternatives and emission data (EPD, PCF, Digital Product Passport)", src:"levers", lever:4 },
    { t:"e.g. bending instead of welding, cold-welding on site, early technical clarification to avoid NCRs and rework", src:"levers", lever:5 },
  ]},
  { id:"og_chemicals", scope:"Scope 3 — Value Chain Emissions", category:"Chemicals", sub:"", buttons:["s3_chem"], words:[
    { t:"alternative chemicals, most environmentally friendly chemicals for installation / operation", d:"111001110", p:"0110" },
    { t:"lowest chemical consumption for installation, operation, maintenance etc.", d:"000000000", p:"0000" },
  ]},
  { id:"og_lifecycle", scope:"Scope 3 — Value Chain Emissions", category:"Lifecycle", sub:"", buttons:["s3_lca"], words:[
    { t:"increase lifespan of equipment or facility", d:"111111110", p:"0001" },
    { t:"Purchase Order / Tech spec request for Environmental Product Declarations (EPDs)", d:"011111111", p:"1111" },
    { t:"e.g. compare embodied and operational carbon of modify, repair, replace or new for each work pack", src:"levers", lever:1 },
    { t:"e.g. track baseline, forecast and actual CO₂ per prefab package; feed results back to engineering", src:"levers", lever:6 },
  ]},
  { id:"og_reuse", scope:"Scope 3 — Value Chain Emissions", category:"Re-use, Re-cycle", sub:"", buttons:["s3_reuse"], words:[
    { t:"re-use of existing material or equipment", d:"011111111", p:"1101" },
    { t:"check / evaluate surplus stock", d:"011111111", p:"1001" },
    { t:"consider environmental benefits of hiring over buying equipment / tools / non-permanent support/structure/equipment", d:"010100011", p:"1101" },
    { t:"e.g. repair spools instead of replacing them", src:"levers", lever:5 },
  ]},
  { id:"og_waste", scope:"Scope 3 — Value Chain Emissions", category:"Waste evaluation", sub:"", buttons:["s3_waste"], words:[
    { t:"recycling potential considered", d:"011111111", p:"1001" },
    { t:"reuse elsewhere on facility or add to surplus stock", d:"011111110", p:"1001" },
    { t:"consider decommissioning / disposal methods", d:"011111110", p:"1001" },
  ]},
  { id:"og_transport", scope:"Scope 3 — Value Chain Emissions", category:"Transport", sub:"", buttons:["s3_trans"], words:[
    { t:"source as locally as possible", d:"011111111", p:"1000" },
    { t:"ship in bulk", d:"011111111", p:"1100" },
    { t:"consider transport mode overland/sea e-transport and route of lowest emissions", d:"000000001", p:"1000" },
    { t:"for surveys use installation personnel on the platform", d:"001100110", p:"1100" },
    { t:"use 3rd party inspection if supplier is not local", d:"011011000", p:"1000" },
  ]},
  { id:"og_remote", scope:"Scope 3 — Value Chain Emissions", category:"Remote technology", sub:"", buttons:["s3_remote"], words:[
    { t:"e.g. Surveys: Drones/HoloLens/Ayelix/Capnor, 3D modelling", d:"111100100", p:"1100" },
  ]},
  { id:"og_automated", scope:"Scope 3 — Value Chain Emissions", category:"Automated solutions", sub:"", buttons:["s3_remote"], words:[
    { t:"e.g. online monitoring options / sensors / remote configuration and maintenance /patch updates / standardized (off-the-shelf) solutions", d:"111111110", p:"1000" },
  ]},
];

// Guide-word categories for one opportunity: by the Screening button it came from, else by its type.
function oppGuideFor(o) {
  const id = o && o._screeningId && oppButtonId(o._screeningId);
  if (id) { const hit = OPP_GUIDE.filter(c => c.buttons.includes(id)); if (hit.length) return hit; }
  const t = (o && o.type) || "";
  if (!/^Scope [123]/.test(t)) return [];
  if (t.startsWith("Scope 1")) return OPP_GUIDE.filter(c => c.id==="og_direct");
  const rules = [[/System/i,"og_system"],[/Layout|Design/i,"og_layout"],[/Alternative/i,"og_altres"],[/Material/i,"og_material"],
                 [/Chemical/i,"og_chemicals"],[/Lifecycle/i,"og_lifecycle"],[/Re-?use|Re-?cycle/i,"og_reuse"],[/Waste/i,"og_waste"],
                 [/Transport/i,"og_transport"],[/Remote|Automated/i,"og_remote og_automated"]];
  const hit = rules.find(([re]) => re.test(t));
  return hit ? OPP_GUIDE.filter(c => hit[1].split(" ").includes(c.id)) : [];
}


// ── Environmental aspect categories (from aspects reference library) ──────────
const RISK_CATEGORIES = [
  {
    cat: '1. Emission to Air',
    color: 'red',
    items: [
      { id:'air_01', sub: 'Plant stack / vent emissions', hint: 'Integrated combustion plant, gas turbines, boilers, heaters', aspect: 'NOₓ, SO₂, CO, PM₁₀ exceeding permit or regulatory limits', legalRef: 'Forurensningsloven §11 (M); Forurensningsforskriften Kap.27 (MCP) (M)' },
      { id:'air_02', sub: 'Diesel engine emissions', hint: 'Standalone generators, temporary construction machinery', aspect: 'NOₓ, PM from diesel combustion; contributes to NOₓ tax liability', legalRef: 'NOx-avgiften (M); Forurensningsloven §7 (M); EU Reg. 2016/1628 (M)' },
      { id:'air_03', sub: 'Flaring volumes & composition', hint: 'Commissioning purge, emergency relief, production upsets', aspect: 'Combustion products; unburnt hydrocarbons; black smoke; GHG; NOₓ and CO₂ tax liability', legalRef: 'Aktivitetsforskriften Kap.XI (flaring) (M); CO2-avgiften (M); NOx-avgiften (M)' },
      { id:'air_04', sub: 'Fugitive emissions', hint: 'HCs, VOCs from flanges, valve stems, loading operations, tank venting, HVAC, from loosen seals/bolt caused by vibration', aspect: 'Atmospheric VOC / methane release; contribution to GHG inventory', legalRef: 'Forurensningsloven §7 (M); EU Methane Reg. 2024/1787 LDAR (BP, EEA pending)' },
      { id:'air_05', sub: 'Dust generation', hint: 'Bulk excavation, demolition, dry material handling, demolition', aspect: 'Nuisance dust or PM₁₀ affecting receptors; contaminated dust if hazmat present', legalRef: 'Forurensningsloven §7 (M); Forurensningsforskriften Kap.7 (PM10) (M)' },
      { id:'air_06', sub: 'Marine vessel air emissions', hint: 'Supply vessels, installation vessels, PSVs', aspect: 'SOₓ, NOₓ, PM, black carbon — ECA compliance', legalRef: 'MARPOL Annex VI (SOx/NOx ECA) (M); NOx-avgiften (M)' },
      { id:'air_07', sub: 'Energy consumption', hint: 'Process design, utilities, lighting, HVAC, compression systems', aspect: 'Excessive energy consumption; GHG emissions; regulatory or contractual energy targets', legalRef: 'EU EED 2023/1791 Art.11 (≥85TJ) (M); ISO 50001 (BP unless ≥85TJ)' },
      { id:'air_08', sub: 'Paint & surface treatment VOCs', hint: 'Maintenance painting, blasting, coating operations', aspect: 'VOC emissions from solvents; contaminated blast grit; paint waste', legalRef: 'EU Paints Directive 2004/42/EC (VOC) (M); Produktkontrolloven §3 (M)' },
      { id:'air_09', sub: 'Air quality baseline monitoring', hint: 'Facilities near sensitive receptors (residential, schools, hospitals); emission permit applications under Forurensningsloven §11; EIA', aspect: 'Permit refused or inappropriate emission limit set without pre-project background data; inability to attribute project contribution', legalRef: 'Forurensningsloven §11 (M); EIA Dir. 2011/92/EU Annex IV (M)' },
    ],
  },
  {
    cat: '2. Discharge to Water & Marine Environment',
    color: 'blue',
    items: [
      { id:'wat_01', sub: 'Ballast water (vessels)', hint: 'Vessel operations, installation support vessels', aspect: 'Introduction of non-indigenous species via ballast water exchange', legalRef: 'Ballastvannforskriften FOR-2017-09-08-1368 (M); IMO BWM Convention 2004 (M)' },
      { id:'wat_02', sub: 'Vessel fuel & lubricants', hint: 'Marine support operations, installation vessels', aspect: 'Accidental oil discharge from vessel machinery or fuel transfer', legalRef: 'MARPOL Annex I (M); Forskrift om miljømessig sikkerhet for skip FOR-2012-05-30-488 (M)' },
      { id:'wat_03', sub: 'Grey water & sewage (vessels)', hint: 'Crew vessels, installation vessels, FPSOs', aspect: 'Sewage discharge within 12 nm or in special areas', legalRef: 'MARPOL Annex IV (M); MARPOL-forskriften FOR-1983-06-16-1122 (M)' },
      { id:'wat_04', sub: 'Cooling water thermal discharge', hint: 'Power plant cooling, electrolyser cooling, process cooling', aspect: 'Elevated temperature affecting dissolved oxygen and species behaviour in receiving water', legalRef: 'Forurensningsloven §7 (M); EU WFD 2000/60/EC Art.4 (M via EEA)' },
      { id:'wat_05', sub: 'Produced water', hint: 'Oil & gas production operations', aspect: 'Discharge of produced water with hydrocarbons, scale inhibitors, NORM', legalRef: 'Forurensningsloven §11 (M); Aktivitetsforskriften Kap.XI (M); OSPAR Rec.2001/1 (BP)' },
      { id:'wat_06', sub: 'Process wastewater design', hint: 'Chemical injection, utility systems, drains', aspect: 'Design of wastewater streams — volume, composition, treatment route', legalRef: 'Forurensningsloven §11 (M); NORSOK S-003 (M on NCS petroleum, BP elsewhere)' },
      { id:'wat_07', sub: 'Seabed sediment disturbance', hint: 'Dredging, trenching, anchor dragging, jetting, structure installation', aspect: 'Sediment plume; burial of benthic communities; contaminant resuspension', legalRef: 'Naturmangfoldloven §53 (M, <12nm); Havvernloven 2025 (M, NCS); OSPAR Annex III (M)' },
      { id:'wat_08', sub: 'Water quality baseline', hint: 'Onshore watercourse crossings; discharge permitting under Forurensningsloven §11; offshore produced water permitting', aspect: 'Permit refused or inappropriate conditions set without baseline evidence; inability to demonstrate no deterioration under WFD Art. 4', legalRef: 'Forurensningsloven §11 (M); WFD Art.4 (M via EEA); Aktivitetsforskriften Kap.X (M)' },
      { id:'wat_09', sub: 'Marine baseline survey (benthic, ROV, seabed characterisation)', hint: 'Offshore installation, pipeline or cable routing, anchor deployment, dredging', aspect: 'Unable to demonstrate pre-installation seabed condition; permit refused; unexpected sensitive habitat (cold-water coral, maerl) triggering stop-work', legalRef: 'Aktivitetsforskriften Kap.X (M); Havvernloven 2025 (M if NCS/MPA)' },
      { id:'wat_10', sub: 'Geophysical / UXO survey', hint: 'Offshore seabed operations; pipeline or cable route survey; anchor pattern; jack-up preloading; construction in former conflict areas', aspect: 'Unknown seabed obstacles, contamination, UXO, or unstable ground; dropped object risk; unexpected habitat disturbance; jack-up punch-through', legalRef: 'Aktivitetsforskriften (M — pre-survey duty); NORSOK S-003 §5 (BP)' },
    ],
  },
  {
    cat: '3. Waste, Materials & Chemicals',
    color: 'amber',
    items: [
      { id:'wst_01', sub: 'Chemicals & hazardous substance inventory (REACH)', hint: 'Chemical specification, procurement, materials selection', aspect: 'Failure to register or control SVHCs; non-compliant use of restricted substances', legalRef: 'REACH Reg. 1907/2006 (M via EEA); Produktkontrolloven §§3–5 (M)' },
      { id:'wst_02', sub: 'Waste hierarchy — materials selection', hint: 'Design decisions, material specification', aspect: 'Generation of excess or non-recyclable waste due to poor design choices', legalRef: 'Forurensningsloven §28 (M); EU WFD 2008/98/EC Art.4 (M via EEA); NORSOK S-003 (BP)' },
      { id:'wst_03', sub: 'Hazardous waste', hint: 'Excavated contaminated soil, chemical containers, insulation, first-fill residues', aspect: 'Improper storage, transport, or disposal of hazardous waste categories', legalRef: 'Avfallsforskriften kap.11 (M); Forurensningsloven §32 (M); NORSOK S-003 (BP)' },
      { id:'wst_04', sub: 'Packaging waste', hint: 'Procurement of equipment, materials, consumables', aspect: 'Non-recyclable or excessive packaging waste volumes', legalRef: 'Avfallsforskriften kap.7 (M); EU PPWR 2025/40 (M via EEA, from Aug 2026)' },
      { id:'wst_05', sub: 'Refrigerants & blowing agents (F-gas)', hint: 'HVAC design, insulation foam specification, fire suppression systems', aspect: 'Use of high-GWP HFCs; F-gas leakage and loss', legalRef: 'Produktforskriften kap.6a (M); EU F-Gas Reg. 2024/573 (M via EEA)' },
      { id:'wst_06', sub: 'Asbestos', hint: 'Legacy equipment, pipe lagging, insulation removal in older facilities', aspect: 'Asbestos fibre release during maintenance or demolition', legalRef: 'Forskrift om utførelse av arbeid kap.4 (M); EU Dir. 2009/148/EC (M via EEA)' },
      { id:'wst_07', sub: 'NORM — naturally occurring radioactive material', hint: 'Produced water scaling, pigging returns, sand production, deposition in vessels', aspect: 'Accumulation and disposal of NORM-contaminated scale, sludge, pigging waste', legalRef: 'Strålevernloven (M); Strålevernforskriften (M) — NORM waste; NORSOK S-003 (BP)' },
      { id:'wst_08', sub: 'Radioactive measurement sources', hint: 'Density gauges, level gauges, nuclear logging tools', aspect: 'Loss, damage, or disposal of sealed radioactive sources', legalRef: 'Strålevernloven (M); Strålevernforskriften §§14, 25 (M)' },
      { id:'wst_09', sub: 'Heavy metals in systems', hint: 'Legacy coating systems (lead paint), alloy materials, anti-corrosion anodes', aspect: 'Release of lead, cadmium, mercury, or chromium during maintenance or decommissioning', legalRef: 'REACH Annex XVII (M via EEA); Forurensningsloven §7 (M); NORSOK S-003 (BP)' },
      { id:'wst_10', sub: 'Chemical flushing & pigging', hint: 'Commissioning clean-up, pipeline maintenance, change of service', aspect: 'Generation of chemically contaminated flush water requiring treatment and disposal', legalRef: 'Forurensningsloven §7 (M); Avfallsforskriften kap.11 (M); NORSOK S-003 (BP)' },
      { id:'wst_11', sub: 'Tank cleaning', hint: 'Tank inspection, change of service, decommissioning', aspect: 'Oily sludge or chemical residue requiring hazardous waste disposal', legalRef: 'Avfallsforskriften kap.11 (M); Forurensningsloven §32 (M); NORSOK S-003 (BP)' },
      { id:'wst_12', sub: 'Subsea structure removal', hint: 'Decommissioning of pipelines, umbilicals, templates, jackets', aspect: 'Contaminated materials, marine litter, seabed disturbance', legalRef: 'Petroleumsloven kap.5 (§5-3) (M); OSPAR Dec. 98/3 (M); London Protocol Art.4 (M)' },
    ],
  },
  {
    cat: '4. Land, Soil & Contamination',
    color: 'brown',
    items: [
      { id:'land_01', sub: 'Bulk excavation', hint: 'Site preparation, foundation works, cable trenching', aspect: 'Loss of topsoil; disturbance of contaminated ground; peat or organic soil release', legalRef: 'Forurensningsforskriften kap.2 (M); Forurensningsloven §7 (M)' },
      { id:'land_02', sub: 'Topsoil management', hint: 'Stripping, stockpiling, and reinstatement of topsoil', aspect: 'Loss of topsoil quality; failure to reinstate appropriate substrate for habitat recovery', legalRef: 'Forurensningsloven §7 (M); Naturmangfoldloven §§4-6 (M)' },
      { id:'land_03', sub: 'Soil erosion & sediment control', hint: 'Graded surfaces, unpaved haul roads, stockpiles, borrow pits', aspect: 'Sediment runoff to watercourse; loss of topsoil from disturbed areas', legalRef: 'Vannressursloven §5 (M); Forurensningsloven §7 (M)' },
      { id:'land_04', sub: 'Land contamination survey', hint: 'Previous industrial use, infilled land, leaking USTs', aspect: 'Contamination of soil or groundwater; worker and receptor exposure', legalRef: 'Forurensningsforskriften kap.2 (M); Forurensningsloven §11 (M)' },
      { id:'land_05', sub: 'Floodplain encroachment', hint: 'Facility siting, bund design, drainage routing', aspect: 'Increased flood risk to third parties; loss of flood storage volume', legalRef: 'Plan- og bygningsloven §28-1 (M); TEK17 §7-2 flom (M)' },
      { id:'land_06', sub: 'Habitat reinstatement', hint: 'Post-construction restoration, decommissioning, site clearance', aspect: 'Failure to reinstate disturbed ground to pre-existing or agreed habitat quality', legalRef: 'Forurensningsloven §11 vilkår (M); NORSOK S-003 (M NCS/BP)' },
      { id:'land_07', sub: 'Concrete demolition waste', hint: 'Structure removal, decommissioning of onshore facilities', aspect: 'Alkaline debris; potential contamination; high volume for disposal or recycling', legalRef: 'TEK17 §9-6/§9-9 avfallsplan (M); Avfallsforskriften kap.11 (M)' },
      { id:'land_08', sub: 'Ground disturbance near infrastructure', hint: 'Pipeline crossings, road crossings, utility corridors', aspect: 'Damage to existing buried services; unplanned releases from third-party infrastructure', legalRef: 'Ledningsregistreringsforskriften (M); Forurensningsloven §7 (M)' },
    ],
  },
  {
    cat: '5. Ecology & Biodiversity',
    color: 'green',
    items: [
      { id:'eco_01', sub: 'Protected habitat & designations', hint: 'Siting, ground clearance, cable/pipeline routing', aspect: 'Loss of or disturbance to Natura 2000, RAMSAR, or nationally protected habitat', legalRef: 'Naturmangfoldloven §§33-51 (M); Ramsar Convention (M); Bern Conv. Art.4 (M)' },
      { id:'eco_02', sub: 'Protected species — terrestrial', hint: 'Vegetation removal, excavation in known habitat', aspect: 'Disturbance or harm to red-listed or Annex IV species (bats, reptiles, insects)', legalRef: 'Naturmangfoldloven §§4-6,23-24 (M); Bern Convention Art.6, App.II (M)' },
      { id:'eco_03', sub: 'Vegetation clearance', hint: 'Land clearing, access track construction, cable trenching', aspect: 'Habitat loss; harm to nesting birds or protected plant species', legalRef: 'Naturmangfoldloven §§15-27 (M); Bern Convention Art.5,6 (M)' },
      { id:'eco_04', sub: 'Invasive species', hint: 'Earthworks, material import, equipment mobilisation', aspect: 'Introduction or spread of invasive plant or animal species', legalRef: 'Naturmangfoldloven §§28-30 (M); Forskrift om fremmede organismer 2015 (M)' },
      { id:'eco_05', sub: 'Ecological connectivity', hint: 'Linear construction, fencing, culverting', aspect: 'Severance of wildlife corridors (hedgerows, riparian margins, migration routes)', legalRef: 'Naturmangfoldloven §§4-5,10 (M); NORSOK S-003 (M on NCS petroleum, BP elsewhere)' },
      { id:'eco_06', sub: 'Marine / freshwater ecosystem', hint: 'Seabed disturbance, anchoring/trenching, piling, dewatering outfall, cofferdam, seismic surveys, vessel operations, sonar', aspect: 'Disruption to protected species migration/spawning, acoustic disturbance, injury, or displacement; physical damage to cold-water coral, maerl beds, biogenic reef, or priority seabed habitat', legalRef: 'Naturmangfoldloven §§15-27,53 (M); Havvernloven (M outside 12nm); OSPAR Annex III (M)' },
      { id:'eco_07', sub: 'Bird collision & displacement', hint: 'Wind turbines, flare stacks, tall structures, marine platforms, construction lighting', aspect: 'Collision mortality or displacement of migratory or breeding birds', legalRef: 'Naturmangfoldloven §§15-27 (M); Bern Convention Art.4,6 (M)' },
      { id:'eco_08', sub: 'Light pollution & ecology', hint: 'Floodlighting, flare lighting, platform lighting', aspect: 'Disruption to nocturnal species (bats, insects, seabirds) behaviour and movement', legalRef: 'Naturmangfoldloven §6 duty of care (M); no NO ALAN standard - planning conditions (BP)' },
      { id:'eco_09', sub: 'Peat & carbon-rich soil disturbance', hint: 'Onshore trenching, grading, borrow pits in peatland', aspect: 'Release of stored carbon; peat subsidence; loss of protected bog habitat', legalRef: 'Naturmangfoldloven §56a peat ban 2026 (M); Forurensningsloven §7 (M)' },
      { id:'eco_10', sub: 'Habitat / Ecological survey (desk study/walk over)', hint: 'Any onshore project with potential ecological sensitivity; EIA scoping; planning application; consider seasonal survey windows', aspect: 'Failure to identify habitats or designated sites before design — consent delay, stop-work, or inadequate mitigation design', legalRef: 'Naturmangfoldloven §8 (M); EIA screening under Pbl/KU-forskrift if required (M)' },
      { id:'eco_11', sub: 'Noise boundary limits', hint: 'Compressors, turbines, processing plant, generators, pressure testing, relief valve lift, venting, flaring, piling or blasting', aspect: 'Noise at community boundary exceeding regulatory or planning limits; high impulse or sustained noise; disturbance to nesting habitats or interference to migratory pathways', legalRef: 'Forurensningsloven §6 (M); T-1442 noise guideline (M in practice); NORSOK S-002 (BP)' },
      { id:'eco_12', sub: 'Ground vibration', hint: 'Piling, blasting, heavy compaction, road traffic from heavy plant', aspect: 'Structural damage to third-party property; nuisance vibration', legalRef: 'Forurensningsloven §6 (M); NS 8176 vibration standard (M via planning conditions)' },
      { id:'eco_13', sub: 'Underwater noise — pile driving', hint: 'Offshore monopile installation, jacket installation, subsea piling', aspect: 'Acoustic injury or disturbance to fish and marine mammals', legalRef: 'Naturmangfoldloven §§15-27 (M); OSPAR guidance on underwater noise (BP)' },
    ],
  },
  {
    cat: '6. Community, Heritage and Landscape',
    color: 'purple',
    items: [
      { id:'com_01', sub: 'Archaeological impact & desk-based assessment', hint: 'Ground breaking, piling, trenching, seabed operations; any ground disturbance onshore or planning application in areas of archaeological sensitivity', aspect: 'Disturbance or destruction of legally protected remains; failure to identify designated sites before works — stop-work, consent refused or conditions applied without adequate baseline', legalRef: 'Kulturminneloven §9 (M); NORSOK S-003 (BP)' },
      { id:'com_02', sub: 'Historic buildings & structures', hint: 'Demolition, modification, or visual impact on listed buildings', aspect: 'Harm to protected or listed built heritage', legalRef: 'Kulturminneloven §15 (M); Plan- og bygningsloven §29-2 (M)' },
      { id:'com_03', sub: 'Seabed cultural heritage', hint: 'Subsea pipeline, cable, or anchor installation', aspect: 'Disturbance of protected wrecks or seabed archaeological sites', legalRef: 'Kulturminneloven §14 (M); Havvernloven (M outside 12nm)' },
      { id:'com_04', sub: 'Chance find procedure', hint: 'Any ground breaking activity', aspect: 'Unanticipated discovery of artefacts, structures, or human remains', legalRef: 'Kulturminneloven §8 (M); IFC PS8 chance find (BP unless DFI)' },
      { id:'com_05', sub: 'Cultural landscape', hint: 'Design of installations in areas with designated cultural landscape value', aspect: 'Change to the character of a culturally significant landscape', legalRef: 'Naturmangfoldloven §36 (M); Kulturminneloven §15 (M)' },
      { id:'com_06', sub: 'Visual landscape impact', hint: 'Siting of above-ground structures, masts, flare stacks, wind turbines', aspect: 'Visual intrusion on protected landscape or sensitive scenic views', legalRef: 'Plan- og bygningsloven §29-2 (M); NORSOK S-003 (BP)' },
      { id:'com_07', sub: 'Community stakeholder engagement', hint: 'All phases with potential community impact', aspect: 'Inadequate engagement; community complaints; loss of social licence', legalRef: 'Plan- og bygningsloven §5-1 (M); Aarhus Convention (M)' },
      { id:'com_08', sub: 'Traffic & access disruption', hint: 'Heavy haulage routes, port access, offshore logistics, abnormal loads', aspect: 'Road damage, traffic congestion, community access restriction', legalRef: 'Vegtrafikkloven; Forskrift om bruk av kjøretøy Kap.5 (M)' },
      { id:'com_09', sub: 'Employment & local economy', hint: 'Project workforce planning, supply chain decisions', aspect: 'Missed opportunity for local content; social licence risk', legalRef: 'IFC PS1/PS4 local content (BP); CSRD/ESRS S1 (M if in-scope)' },
      { id:'com_10', sub: 'Indigenous peoples — Sámi', hint: 'Projects in Sámi traditional lands (Finnmark/Troms/Nordland)', aspect: 'Impact on Sámi reindeer herding, cultural heritage, and traditional land use', legalRef: 'Reindriftsloven (M); Finnmarksloven (M); ILO-169 (M)' },
      { id:'com_11', sub: 'Socioeconomic baseline', hint: 'Major projects near communities; EIA requirement; IFC PS1 projects; projects affecting employment, livelihoods, or access', aspect: 'Inadequate characterisation of baseline; EIA non-compliant; social licence risk; inability to detect and attribute project-induced socioeconomic change', legalRef: 'EU EIA Directive 2011/92/EU Annex IV (M); IFC PS1 (BP)' },
    ],
  },
  {
    cat: '7. Abnormal Condition and Emergency Response',
    color: 'darkred',
    items: [
      { id:'emg_01', sub: 'Oil spill response plan', hint: 'All offshore and coastal hydrocarbon operations', aspect: 'Inadequate preparedness for accidental oil release; environmental damage', legalRef: 'Forurensningsloven §40 (M); Aktivitetsforskriften Kap. XIII (M, NCS)' },
      { id:'emg_02', sub: 'Chemical spill & containment', hint: 'Chemical storage, dosing systems, loading and offloading, sample points', aspect: 'Release of hazardous chemicals to soil, water, or marine environment', legalRef: 'Forurensningsloven §7 (M); Aktivitetsforskriften Kap. XI (M, NCS); NORSOK S-003 (BP)' },
      { id:'emg_03', sub: 'Spill protection — secondary containment', hint: 'Storage tanks, chemical bunds, drip trays, offshore deck drainage', aspect: 'Inadequate bunding or containment allowing release to ground or water', legalRef: 'Forurensningsloven §7 (M); Innretningsforskriften §40 (M, NCS); NORSOK S-003 (BP)' },
      { id:'emg_04', sub: 'Dropped objects — marine', hint: 'Offshore lifting, crane operations, deck work, personnel transfer', aspect: 'Loss of equipment or materials to seabed; marine debris', legalRef: 'Forurensningsloven §7 (M); Aktivitetsforskriften Kap. XVIII (M, NCS); OSPAR (M)' },
      { id:'emg_05', sub: 'Emergency venting & blowdown', hint: 'Process upsets, ESD activation, commissioning activities', aspect: 'Uncontrolled gas or hydrocarbon release to atmosphere or sea; CO₂ and NOₓ tax liability on vented/flared volumes', legalRef: 'CO2-avgiftsloven (M); NOx-avgiften (M); Aktivitetsforskriften Kap. XI (M, NCS)' },
    ],
  }
];

const ABNORMAL_CONDITIONS = [
  'Unexpected findings',
  'Equipment breakdown or malfunction',
  'Unplanned modification changes',
  'Unforeseen changes in scheduling',
  'Other abnormal conditions',
];

// ── Legal reference → source-document deep links ──────────────────────────────
// Canonical per-instrument URLs against the official publisher (lovdata.no,
// eur-lex.europa.eu, imo.org, ospar.org, coe.int, standard.no, regjeringen.no).
// Each was fetch-checked against the live document, EXCEPT the three marked
// `unverified` below, whose publishers return 403 to any automated client —
// those URLs come from the publisher's own search index and open normally in a
// real browser, but should be spot-checked by hand before compliance sign-off.
//
// Where the publisher supports linking straight to a provision, `sec`/`chap`/
// `anx` build that deep link; otherwise the citation lands on the document.
// Lovdata section anchors were confirmed against real sections (e.g. §28 of
// Forurensningsloven, §56a of Naturmangfoldloven, §28-1 of Pbl); Lovdata
// KAPITTEL_ chapter anchors are search-confirmed rather than fetch-confirmed,
// so a chapter cite degrades to the document front page at worst.
const LD_LAW = id => ({ url:"https://lovdata.no/lov/"+id,
                        sec:s=>"https://lovdata.no/lov/"+id+"/§"+s,
                        chap:c=>"https://lovdata.no/dokument/NL/lov/"+id+"/KAPITTEL_"+c });
const LD_FOR = id => ({ url:"https://lovdata.no/forskrift/"+id,
                        sec:s=>"https://lovdata.no/forskrift/"+id+"/§"+s,
                        chap:c=>"https://lovdata.no/dokument/SF/forskrift/"+id+"/KAPITTEL_"+c });
const EURLEX = u  => ({ url:u, sec:s=>u+"#art_"+s });
const PLAIN  = u  => ({ url:u });

const LEGAL_SOURCES = [
  // Not an instrument — this citation states that NO Norwegian standard exists
  // (artificial light at night), so there is nothing to link to. url:null makes
  // the register render it as plain text rather than a dead search link.
  { test:/^no\s+NO\s+ALAN\b/i,                     url:null },
  // ── Norwegian statutes (lover) ──
  { test:/forurensningsloven/i,                    ...LD_LAW("1981-03-13-6") },
  { test:/naturmangfoldloven/i,                    ...LD_LAW("2009-06-19-100") },
  { test:/kulturminneloven/i,                      ...LD_LAW("1978-06-09-50") },
  { test:/plan-?\s*og\s*bygningsloven|\bpbl\b/i,   ...LD_LAW("2008-06-27-71") },
  { test:/petroleumsloven/i,                       ...LD_LAW("1996-11-29-72") },
  { test:/vannressursloven/i,                      ...LD_LAW("2000-11-24-82") },
  { test:/str[åa]levernloven/i,                    ...LD_LAW("2000-05-12-36") },
  { test:/produktkontrolloven/i,                   ...LD_LAW("1976-06-11-79") },
  { test:/reindriftsloven/i,                       ...LD_LAW("2007-06-15-40") },
  { test:/finnmarksloven/i,                        ...LD_LAW("2005-06-17-85") },
  { test:/vegtrafikkloven/i,                       ...LD_LAW("1965-06-18-4") },
  { test:/havvernloven/i,                          ...LD_LAW("2025-06-10-33") },
  { test:/co2-?avgift/i,                           ...LD_LAW("1990-12-21-72") },
  // ── Norwegian regulations (forskrifter) ── specific names before generic ones
  { test:/ballastvannforskriften/i,                ...LD_FOR("2017-09-08-1368") },
  { test:/marpol-forskriften/i,                    ...LD_FOR("1983-06-16-1122") },
  { test:/milj[øo]messig sikkerhet/i,              ...LD_FOR("2012-05-30-488") },
  { test:/aktivitetsforskriften/i,                 ...LD_FOR("2010-04-29-613") },
  { test:/innretningsforskriften/i,                ...LD_FOR("2010-04-29-634") },
  { test:/forurensningsforskriften/i,              ...LD_FOR("2004-06-01-931") },
  { test:/avfallsforskriften/i,                    ...LD_FOR("2004-06-01-930") },
  { test:/produktforskriften/i,                    ...LD_FOR("2004-06-01-922") },
  { test:/str[åa]levernforskriften/i,              ...LD_FOR("2016-12-16-1659") },
  { test:/fremmede organismer/i,                   ...LD_FOR("2015-06-19-716") },
  { test:/utf[øo]relse av arbeid/i,                ...LD_FOR("2011-12-06-1357") },
  { test:/bruk av kj[øo]ret[øo]y/i,                ...LD_FOR("1990-01-25-92") },
  { test:/tek17/i,                                 ...LD_FOR("2017-06-19-840") },
  { test:/ledningsregistrering/i,                  ...LD_FOR("2020-12-18-2986") },
  { test:/ku-forskrift/i,                          ...LD_FOR("2017-06-21-854") },
  { test:/nox-?avgift/i,                           ...LD_FOR("2001-12-11-1451") },  // særavgiftsforskriften kap. 3-19
  // ── EU (EUR-Lex) ── consolidated versions where per-article anchors need them
  { test:/2009\/148/,                              ...EURLEX("https://eur-lex.europa.eu/eli/dir/2009/148/oj") },
  { test:/2023\/1791|\beed\b/i,                    ...EURLEX("https://eur-lex.europa.eu/eli/dir/2023/1791/oj") },
  { test:/2024\/573|f-gas/i,                       ...EURLEX("https://eur-lex.europa.eu/eli/reg/2024/573/oj") },
  { test:/2024\/1787|methane reg/i,                ...EURLEX("https://eur-lex.europa.eu/eli/reg/2024/1787/oj") },
  { test:/2004\/42|paints directive/i,             ...EURLEX("https://eur-lex.europa.eu/eli/dir/2004/42/2021-07-16") },
  { test:/2025\/40|ppwr/i,                         ...EURLEX("https://eur-lex.europa.eu/eli/reg/2025/40/oj") },
  { test:/2016\/1628/,                             ...EURLEX("https://eur-lex.europa.eu/eli/reg/2016/1628/oj") },
  { test:/2008\/98/,                               ...EURLEX("https://eur-lex.europa.eu/eli/dir/2008/98/oj") },
  { test:/2000\/60|\bwfd\b/i,                      ...EURLEX("https://eur-lex.europa.eu/eli/dir/2000/60/2026-05-10") },
  { test:/2011\/92|eia dir/i,                      ...EURLEX("https://eur-lex.europa.eu/eli/dir/2011/92/2014-05-15") },
  { test:/csrd|esrs/i,                             ...PLAIN("https://eur-lex.europa.eu/eli/reg_del/2023/2772/oj") },
  { test:/reach|1907\/2006/i,   url:"https://eur-lex.europa.eu/eli/reg/2006/1907/2026-05-11",
    sec:s=>"https://eur-lex.europa.eu/eli/reg/2006/1907/2026-05-11#art_"+s,
    anx:a=>"https://eur-lex.europa.eu/eli/reg/2006/1907/2026-05-11#anx_"+a },
  // ── International conventions & bodies ──
  { test:/ospar dec/i,          ...PLAIN("https://www.ospar.org/documents?d=32703") },
  { test:/ospar rec/i,          ...PLAIN("https://www.ospar.org/documents?d=32591") },
  { test:/underwater noise/i,   ...PLAIN("https://www.ospar.org/work-areas/eiha/noise") },
  { test:/ospar/i,              ...PLAIN("https://www.ospar.org/convention/text") },
  { test:/bwm|ballast water management/i, ...PLAIN("https://www.imo.org/en/About/Conventions/Pages/International-Convention-for-the-Control-and-Management-of-Ships%27-Ballast-Water-and-Sediments-(BWM).aspx") },
  { test:/london protocol/i,    ...PLAIN("https://www.imo.org/en/OurWork/Environment/Pages/London-Convention-Protocol.aspx") },
  { test:/marpol/i,             ...PLAIN("https://www.imo.org/en/about/Conventions/Pages/International-Convention-for-the-Prevention-of-Pollution-from-Ships-(MARPOL).aspx") },
  { test:/bern conv/i,          ...PLAIN("https://www.coe.int/en/web/bern-convention/texte-de-la-convention") },
  { test:/ramsar/i,             ...PLAIN("https://www.ramsar.org/document/present-text-convention-wetlands"), unverified:true },
  { test:/aarhus/i,             ...PLAIN("https://unece.org/environment-policy/public-participation/aarhus-convention/text"), unverified:true },
  { test:/ilo[-\s]?169/i,       ...PLAIN("https://normlex.ilo.org/dyn/nrmlx_en/f?p=NORMLEXPUB:12100:0::NO::P12100_ILO_CODE:C169") },
  { test:/ifc ps/i,             ...PLAIN("https://www.ifc.org/en/insights-reports/2012/ifc-performance-standards") },
  // ── Standards & national guidance ── paid/landing pages, no provision anchors
  { test:/norsok s-002/i,       ...PLAIN("https://online.standard.no/norsok-s-002-2025") },
  { test:/norsok s-003/i,       ...PLAIN("https://online.standard.no/norsok-s-003-2017") },
  { test:/iso 50001/i,          ...PLAIN("https://www.iso.org/standard/69426.html"), unverified:true },
  { test:/ns 8176/i,            ...PLAIN("https://online.standard.no/ns-8176-2017") },
  { test:/t-1442/i,             ...PLAIN("https://www.regjeringen.no/no/dokumenter/retningslinje-for-behandling-av-stoy-i-arealplanlegging/id2857574/") },
];

const ROMAN_VAL = { I:1, V:5, X:10, L:50, C:100 };
function romanToArabic(r) {
  const s = String(r).toUpperCase();
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN_VAL[s[i]], next = ROMAN_VAL[s[i+1]];
    n += (next && v < next) ? -v : v;
  }
  return n;
}
// Turn one citation ("Forurensningsloven §11", "Aktivitetsforskriften Kap. XI")
// into the deepest link its publisher supports.
function legalRefLink(citeText) {
  const src = LEGAL_SOURCES.find(s => s.test.test(citeText));
  if (!src) {   // unknown instrument — fall back to a Lovdata search rather than a wrong deep link
    const bare = citeText.replace(/§.*/,"").replace(/kap\.?\s*\S*/i,"").trim();
    return "https://lovdata.no/register/lover?q=" + encodeURIComponent(bare);
  }
  if (src.anx) {                                     // "REACH Annex XVII"
    const m = citeText.match(/annex\s+([IVXL]+)\b/i);
    if (m) return src.anx(m[1].toUpperCase());
  }
  if (src.sec) {
    // "§§4-6" / "§§3–5" is a RANGE of sections — deep-link the first of the range.
    // "§5-3" / "§28-1" is a single COMPOUND section number — keep it whole.
    const range = citeText.match(/§§\s*(\d+)/);
    if (range) return src.sec(range[1]);
    const one = citeText.match(/§\s*(\d+[a-z]?(?:-\d+)*)/i);
    if (one) return src.sec(one[1]);
    const art = citeText.match(/\bart\.?\s*(\d+)/i);  // EU: "Art.4", "Art.11"
    if (art) return src.sec(art[1]);
  }
  if (src.chap) {
    const roman = citeText.match(/kap\.?\s*([IVXL]+)\b/i);
    if (roman) return src.chap(romanToArabic(roman[1]));
    const arabic = citeText.match(/kap\.?\s*(\d+[a-z]?)/i);
    if (arabic) return src.chap(arabic[1]);
  }
  return src.url;
}
// Verbatim chapter + provision headings, read off each publisher's own document.
// Keyed by the SHIPPED citation text (so a renamed citation still resolves), and
// deliberately left in the source language — these are quoted legal headings, not
// UI copy, so translating them would misquote the instrument.
const LEGAL_TITLES = {
  'Aarhus Convention':
    'United Nations Economic Commission for Europe (UNECE) Convention on access to information, public participation in decision-making and access to justice in environmental matters',
  'Aktivitetsforskriften':
    'Forskrift om utføring av aktiviteter i petroleumsvirksomheten (aktivitetsforskriften)',
  'Aktivitetsforskriften Kap. XI':
    'Kap. XI. Utslipp til ytre miljø mv.',
  'Aktivitetsforskriften Kap. XIII':
    'Kap. XIII. Beredskap',
  'Aktivitetsforskriften Kap. XVIII':
    'Kap. XVIII. Løfteoperasjoner',
  'Aktivitetsforskriften Kap.X':
    'Kap. X. Overvåking av det ytre miljøet',
  'Aktivitetsforskriften Kap.XI':
    'Kap. XI. Utslipp til ytre miljø mv.',
  'Aktivitetsforskriften Kap.XI (flaring)':
    'Kap. XI. Utslipp til ytre miljø mv.',
  'Avfallsforskriften kap.11':
    'Kapittel 11. Farlig avfall',
  'Avfallsforskriften kap.7':
    'Kapittel 7. Emballasje og emballasjeavfall',
  'Ballastvannforskriften FOR-2017-09-08-1368':
    'Forskrift om ballastvannbehandling på skip og flyttbare innretninger',
  'Bern Conv. Art.4':
    'Convention on the Conservation of European Wildlife and Natural Habitats — Article 4 (conservation of habitats of wild flora and fauna species)',
  'Bern Convention Art.4,6':
    'Convention on the Conservation of European Wildlife and Natural Habitats — Article 4 (conservation of habitats) · Article 6 (special protection of fauna species listed in Appendix II)',
  'Bern Convention Art.5,6':
    'Convention on the Conservation of European Wildlife and Natural Habitats — Article 5 (protection of plant species listed in Appendix I) · Article 6 (special protection of fauna species listed in Appendix II)',
  'Bern Convention Art.6, App.II':
    'Convention on the Conservation of European Wildlife and Natural Habitats — Article 6 (special protection of fauna species) · Appendix II (strictly protected fauna species)',
  'CO2-avgiften':
    'Lov om avgift på utslipp av CO2 i petroleumsvirksomhet på kontinentalsokkelen',
  'CO2-avgiftsloven':
    'Lov om avgift på utslipp av CO2 i petroleumsvirksomhet på kontinentalsokkelen',
  'CSRD/ESRS S1':
    'COMMISSION DELEGATED REGULATION (EU) 2023/2772 of 31 July 2023 supplementing Directive 2013/34/EU of the European Parliament and of the Council as regards sustainability reporting standards — ESRS S1 OWN WORKFORCE (Annex I, listed as "European Sustainability Reporting Standard S1 Own workforce")',
  'EIA Dir. 2011/92/EU Annex IV':
    'ANNEX IV — INFORMATION REFERRED TO IN ARTICLE 5(1) (INFORMATION FOR THE ENVIRONMENTAL IMPACT ASSESSMENT REPORT)',
  'EIA screening under Pbl/KU-forskrift if required':
    'Forskrift om konsekvensutredninger',
  'EU Dir. 2009/148/EC':
    'DIRECTIVE 2009/148/EC OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 30 November 2009 on the protection of workers from the risks related to exposure to asbestos at work (codified version)',
  'EU EED 2023/1791 Art.11 (≥85TJ)':
    'Article 11 — Energy management systems and energy audits',
  'EU EIA Directive 2011/92/EU Annex IV':
    'ANNEX IV — INFORMATION REFERRED TO IN ARTICLE 5(1) (INFORMATION FOR THE ENVIRONMENTAL IMPACT ASSESSMENT REPORT)',
  'EU F-Gas Reg. 2024/573':
    'REGULATION (EU) 2024/573 OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 7 February 2024 on fluorinated greenhouse gases, amending Directive (EU) 2019/1937 and repealing Regulation (EU) No 517/2014',
  'EU Methane Reg. 2024/1787 LDAR':
    'REGULATION (EU) 2024/1787 OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 13 June 2024 on the reduction of methane emissions in the energy sector and amending Regulation (EU) 2019/942',
  'EU Paints Directive 2004/42/EC (VOC)':
    'DIRECTIVE 2004/42/EC OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 21 April 2004 on the limitation of emissions of volatile organic compounds due to the use of organic solvents in certain paints and varnishes and vehicle refinishing products and amending Directive 1999/13/EC',
  'EU PPWR 2025/40':
    'REGULATION (EU) 2025/40 OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 19 December 2024 on packaging and packaging waste, amending Regulation (EU) 2019/1020 and Directive (EU) 2019/904, and repealing Directive 94/62/EC',
  'EU Reg. 2016/1628':
    'REGULATION (EU) 2016/1628 OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 14 September 2016 on requirements relating to gaseous and particulate pollutant emission limits and type-approval for internal combustion engines for non-road mobile machinery, amending Regulations (EU) No 1024/2012 and (EU) No 167/2013, and amending and repealing Directive 97/68/EC',
  'EU WFD 2000/60/EC Art.4':
    'Article 4 — Environmental objectives',
  'EU WFD 2008/98/EC Art.4':
    'Article 4 — Waste hierarchy',
  'Finnmarksloven':
    'Lov om rettsforhold og forvaltning av grunn og naturressurser i Finnmark (Finnmarksloven)',
  'Forskrift om bruk av kjøretøy Kap.5':
    'Kapittel 5. Vekt, dimensjoner',
  'Forskrift om fremmede organismer 2015':
    'Forskrift om fremmede organismer',
  'Forskrift om miljømessig sikkerhet for skip FOR-2012-05-30-488':
    'Forskrift om miljømessig sikkerhet for skip og flyttbare innretninger',
  'Forskrift om utførelse av arbeid kap.4':
    'Kapittel 4. Asbestarbeid',
  'Forurensningsforskriften kap.2':
    'Kapittel 2. Opprydding i forurenset grunn ved bygge- og gravearbeider',
  'Forurensningsforskriften Kap.27 (MCP)':
    'Kapittel 27. Utslipp til luft fra mellomstore forbrenningsanlegg',
  'Forurensningsforskriften Kap.7 (PM10)':
    'Kapittel 7. Lokal luftkvalitet',
  'Forurensningsloven §11':
    'Kap. 3. Tillatelse til virksomhet som kan volde forurensning. Konsekvensanalyser. § 11.(særskilt tillatelse til forurensende tiltak)',
  'Forurensningsloven §11 vilkår':
    'Kap. 3. Tillatelse til virksomhet som kan volde forurensning. Konsekvensanalyser. § 11.(særskilt tillatelse til forurensende tiltak)',
  'Forurensningsloven §28':
    'Kap. 5. Om avfall. § 28.(forbud mot forsøpling)',
  'Forurensningsloven §32':
    'Kap. 5. Om avfall. § 32.Håndtering av næringsavfall',
  'Forurensningsloven §40':
    'Kap. 6. Akutt forurensning. § 40.(beredskapsplikt)',
  'Forurensningsloven §6':
    'Kap. 2. Alminnelige bestemmelser om forurensninger. § 6.(hva som forstås med forurensning)',
  'Forurensningsloven §7':
    'Kap. 2. Alminnelige bestemmelser om forurensninger. § 7.(plikt til å unngå forurensning)',
  'Havvernloven':
    'Lov om vern av marin natur utenfor territorialfarvannet (havvernloven)',
  'Havvernloven 2025':
    'Lov om vern av marin natur utenfor territorialfarvannet (havvernloven)',
  'IFC PS1':
    'Performance Standard 1: Assessment and Management of Environmental and Social Risks and Impacts',
  'IFC PS1/PS4 local content':
    'Performance Standard 1: Assessment and Management of Environmental and Social Risks and Impacts · Performance Standard 4: Community Health, Safety, and Security',
  'IFC PS8 chance find':
    'Performance Standard 8: Cultural Heritage',
  'ILO-169':
    'Indigenous and Tribal Peoples Convention, 1989 (No. 169)',
  'IMO BWM Convention 2004':
    'International Convention for the Control and Management of Ships\' Ballast Water and Sediments (BWM)',
  'Innretningsforskriften §40':
    'Kap. V. Fysiske barrierer. § 40.Åpne dreneringsanlegg',
  'ISO 50001':
    'Energy management systems - Requirements with guidance for use (ISO 50001:2018)',
  'Kulturminneloven §14':
    'Kapittel IV. Skipsfunn og fartøyvern. § 14. Skipsfunn.',
  'Kulturminneloven §15':
    'Kap. V. Fredning ved enkeltvedtak. § 15. Fredning av bygninger, anlegg m.v. fra nyere tid.',
  'Kulturminneloven §8':
    'Kap. II. Automatisk fredete kulturminner. § 8. Tillatelse til inngrep i automatisk fredete kulturminner.',
  'Kulturminneloven §9':
    'Kap. II. Automatisk fredete kulturminner. § 9. Undersøkelsesplikt m.v.',
  'Ledningsregistreringsforskriften':
    'Forskrift om innmåling, dokumentasjon og utlevering av geografisk informasjon om ledninger og annen infrastruktur i grunnen, sjø og vassdrag (ledningsregistreringsforskriften)',
  'London Protocol Art.4':
    '1996 Protocol to the Convention on the Prevention of Marine Pollution by Dumping of Wastes and Other Matter, 1972 — Article 4 (dumping of wastes or other matter prohibited except those listed in Annex 1)',
  'MARPOL Annex I':
    'International Convention for the Prevention of Pollution from Ships (MARPOL) — Annex I Regulations for the Prevention of Pollution by Oil (entered into force 2 October 1983)',
  'MARPOL Annex IV':
    'International Convention for the Prevention of Pollution from Ships (MARPOL) — Annex IV Prevention of Pollution by Sewage from Ships (entered into force 27 September 2003)',
  'MARPOL Annex VI (SOx/NOx ECA)':
    'International Convention for the Prevention of Pollution from Ships (MARPOL) — Annex VI Prevention of Air Pollution from Ships (entered into force 19 May 2005)',
  'MARPOL-forskriften FOR-1983-06-16-1122':
    'Forskrift om hindring av forurensning fra skip (MARPOL-forskriften)',
  'Naturmangfoldloven §§15-27':
    'Kapittel III. Artsforvaltning mv. § 15.(forvaltningsprinsipp) (§§ 15–27)',
  'Naturmangfoldloven §§15-27,53':
    'Kapittel III. Artsforvaltning mv. § 15.(forvaltningsprinsipp) (§§ 15–27) · Kapittel VI. Utvalgte naturtyper § 53.(utvelgingens generelle betydning)',
  'Naturmangfoldloven §§28-30':
    'Kapittel IV. Fremmede organismer § 28.(krav til aktsomhet) · § 29.(innførsel) · § 30.(utsetting og omsetning)',
  'Naturmangfoldloven §§33-51':
    'Kapittel V. Områdevern § 33.(mål for områdevern) (§§ 33–51)',
  'Naturmangfoldloven §§4-5,10':
    'Kapittel II. Alminnelige bestemmelser om bærekraftig bruk § 4.(forvaltningsmål for naturtyper og økosystemer) · § 5.(forvaltningsmål for arter) · § 10.(økosystemtilnærming og samlet belastning)',
  'Naturmangfoldloven §§4-6':
    'Kapittel II. Alminnelige bestemmelser om bærekraftig bruk § 4.(forvaltningsmål for naturtyper og økosystemer) · § 5.(forvaltningsmål for arter) · § 6.(generell aktsomhetsplikt)',
  'Naturmangfoldloven §§4-6,23-24':
    'Kapittel II. Alminnelige bestemmelser om bærekraftig bruk § 4.(forvaltningsmål for naturtyper og økosystemer) · § 5.(forvaltningsmål for arter) · § 6.(generell aktsomhetsplikt) · Kapittel III. Artsforvaltning mv. § 23.(prioriterte arter) · § 24.(beskyttelsens innhold)',
  'Naturmangfoldloven §36':
    'Kapittel V. Områdevern § 36.(landskapsvernområder)',
  'Naturmangfoldloven §53':
    'Kapittel VI. Utvalgte naturtyper § 53.(utvelgingens generelle betydning)',
  'Naturmangfoldloven §56a peat ban 2026':
    'Kapittel VI. Utvalgte naturtyper § 56 a.(forbud mot næringsmessig uttak av myr)',
  'Naturmangfoldloven §6 duty of care':
    'Kapittel II. Alminnelige bestemmelser om bærekraftig bruk § 6.(generell aktsomhetsplikt)',
  'Naturmangfoldloven §8':
    'Kapittel II. Alminnelige bestemmelser om bærekraftig bruk § 8.(kunnskapsgrunnlaget)',
  'NORSOK S-002':
    'NORSOK S-002:2025 Arbeidsmiljø',
  'NORSOK S-003':
    'NORSOK S-003:2017 Environmental care',
  'NORSOK S-003 §5':
    'NORSOK S-003:2017 Environmental care',
  'NOx-avgiften':
    'Kap. 3-19. Avgift på NOX',
  'NS 8176 vibration standard':
    'NS 8176:2017 Vibrasjoner og støt - Måling i bygninger av vibrasjoner fra landbasert samferdsel, vibrasjonsklasser og veiledning for bedømmelse av virkning på mennesker',
  'OSPAR':
    'Convention for the Protection of the Marine Environment of the North-East Atlantic',
  'OSPAR Annex III':
    'ANNEX III ON THE PREVENTION AND ELIMINATION OF POLLUTION FROM OFFSHORE SOURCES',
  'OSPAR Dec. 98/3':
    'OSPAR Decision 98/3 on the Disposal of Disused Offshore Installations',
  'OSPAR guidance on underwater noise':
    'OSPAR inventory of measures to mitigate the emission and environmental impact of underwater noise',
  'OSPAR Rec.2001/1':
    'OSPAR Recommendation 2001/1 for the Management of Produced Water from Offshore Installations',
  'Petroleumsloven kap.5 (§5-3)':
    'Kapittel 5. Avslutning av petroleumsvirksomheten. § 5-3. Vedtak om disponering',
  'Plan- og bygningsloven §28-1':
    'Kapittel 28. Krav til byggetomta og ubebygd areal. § 28-1. Byggegrunn, miljøforhold mv.',
  'Plan- og bygningsloven §29-2':
    'Kapittel 29. Krav til tiltaket. § 29-2. Visuelle kvaliteter',
  'Plan- og bygningsloven §5-1':
    'Kapittel 5. Medvirkning i planleggingen. § 5-1. Medvirkning',
  'Produktforskriften kap.6a':
    'Kapittel 6a. Regulering av fluorholdige stoffer',
  'Produktkontrolloven §§3–5':
    '§ 3. Aktsomhetsplikt m.v. · § 4. Myndighet for Kongen. · § 5. Opplysningsplikt.',
  'Produktkontrolloven §3':
    '§ 3. Aktsomhetsplikt m.v.',
  'Ramsar Convention':
    'Convention on Wetlands of International Importance especially as Waterfowl Habitat',
  'REACH Annex XVII':
    'ANNEX XVII — RESTRICTIONS ON THE MANUFACTURE, PLACING ON THE MARKET AND USE OF CERTAIN DANGEROUS SUBSTANCES, MIXTURES AND ARTICLES',
  'REACH Reg. 1907/2006':
    'REGULATION (EC) No 1907/2006 OF THE EUROPEAN PARLIAMENT AND OF THE COUNCIL of 18 December 2006 concerning the Registration, Evaluation, Authorisation and Restriction of Chemicals (REACH), establishing a European Chemicals Agency, amending Directive 1999/45/EC and repealing Council Regulation (EEC) No 793/93 and Commission Regulation (EC) No 1488/94 as well as Council Directive 76/769/EEC and Commission Directives 91/155/EEC, 93/67/EEC, 93/105/EC and 2000/21/EC',
  'Reindriftsloven':
    'Lov om reindrift (reindriftsloven)',
  'Strålevernforskriften (M) — NORM waste':
    'Forskrift om strålevern og bruk av stråling (strålevernforskriften)',
  'Strålevernforskriften §§14, 25':
    'Kapittel II. Generelle bestemmelser om ioniserende og ikke-ioniserende stråling. § 14.Avhending av strålekilder · Kapittel III. Bestemmelser om ioniserende stråling. § 25.Oppbevaring av radioaktive strålekilder',
  'Strålevernloven':
    'Lov om strålevern og bruk av stråling [strålevernloven]',
  'T-1442 noise guideline':
    'Retningslinje for behandling av støy i arealplanlegging (T-1442/2021)',
  'TEK17 §7-2 flom':
    'Kapittel 7. Sikkerhet mot naturpåkjenninger. § 7-2. Sikkerhet mot flom og stormflo',
  'TEK17 §9-6/§9-9 avfallsplan':
    'Kapittel 9. Ytre miljø. § 9-6. Avfallsplan · § 9-9. Sluttrapport for faktisk disponering av avfall',
  'Vannressursloven §5':
    'Kapittel 2. Alminnelige regler om vassdrag. § 5.(forvalteransvar og aktsomhetsplikt)',
  'Vegtrafikkloven':
    'Lov om vegtrafikk (vegtrafikkloven)',
  'WFD Art.4':
    'Article 4 — Environmental objectives',
};
function legalRefTitle(cite) { return LEGAL_TITLES[cite] || ""; }

// Split "Law §x (M); Other reg (BP)" into per-instrument citations with a status tag.
function parseLegalRef(ref) {
  return (ref||"").split(/;\s+/).filter(Boolean).map(part => {
    const m = part.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    if (!m) return { cite: part.trim(), qualifier:"", tag:"none" };
    const q = m[2].trim();
    const startsM = /^M(\s|,|$|\.)/.test(q) || q === "M";
    const hasBP = /BP/.test(q);
    const tag = startsM && hasBP ? "mixed" : startsM ? "m" : /^BP/.test(q) ? "bp" : "mixed";
    return { cite: m[1].trim(), qualifier:q, tag };
  });
}

// The Legal references page and the risk form read citations through the same two helpers,
// so a reference renamed on the page shows under its new name wherever it appears.
const LEGALREF_OVERRIDE_KEY = "env-legalref-overrides";
function readLegalOverrides() {
  try { return JSON.parse(localStorage.getItem(LEGALREF_OVERRIDE_KEY) || "{}") || {}; } catch { return {}; }
}
// Effective citations of one guide-word item: shipped legalRef split per instrument, overrides folded in.
function legalCitationsFor(item, overrides) {
  const ov = overrides || {};
  return parseLegalRef(item.legalRef).map((p, idx) => {
    const key = item.id + "#" + idx, o = ov[key];
    return { key, idx, qualifier:p.qualifier, tag:p.tag,
             name: o?.name ?? p.cite, url: o?.url ?? legalRefLink(p.cite),
             baselineName: p.cite, baselineUrl: legalRefLink(p.cite), override: o };
  });
}
const riskItemById = id => {
  if (!id) return null;
  for (const cat of RISK_CATEGORIES) { const it = cat.items.find(i => i.id === id); if (it) return it; }
  return null;
};
// "Name (qualifier); Name 2 (qualifier)" — the text stored on an aspect, same shape as the shipped legalRef.
const legalRefText = cits => cits.map(c => c.name + (c.qualifier ? " ("+c.qualifier+")" : "")).join("; ");

// ── Color map for guide word categories ──────────────────────────────────────
const COLOR_MAP = {
  teal:   { bg:"var(--cat-teal-bg)",   border:"var(--cat-teal-bd)",   text:"var(--cat-teal-tx)",   head:"var(--cat-teal-hd)" },
  purple: { bg:"var(--cat-purple-bg)", border:"var(--cat-purple-bd)", text:"var(--cat-purple-tx)", head:"var(--cat-purple-hd)" },
  amber:  { bg:"var(--cat-amber-bg)",  border:"var(--cat-amber-bd)",  text:"var(--cat-amber-tx)",  head:"var(--cat-amber-hd)" },
  red:    { bg:"var(--cat-red-bg)",    border:"var(--cat-red-bd)",    text:"var(--cat-red-tx)",    head:"var(--cat-red-hd)" },
  green:  { bg:"var(--cat-green-bg)",  border:"var(--cat-green-bd)",  text:"var(--cat-green-tx)",  head:"var(--cat-green-hd)" },
  blue:   { bg:"var(--cat-blue-bg)",   border:"var(--cat-blue-bd)",   text:"var(--cat-blue-tx)",   head:"var(--cat-blue-hd)" },
  gray:    { bg:"var(--cat-gray-bg)",    border:"var(--cat-gray-bd)",    text:"var(--cat-gray-tx)",    head:"var(--cat-gray-hd)"    },
  brown:   { bg:"var(--cat-brown-bg)",   border:"var(--cat-brown-bd)",   text:"var(--cat-brown-tx)",   head:"var(--cat-brown-hd)"   },
  darkred: { bg:"var(--cat-darkred-bg)", border:"var(--cat-darkred-bd)", text:"var(--cat-darkred-tx)", head:"var(--cat-darkred-hd)" },
};

// Theme = one data-attribute; every token value lives in public/index.html (P25)
function applyTheme(name) { document.documentElement.dataset.theme = name; }

// ── Design tokens (CSS var references) ───────────────────────────────────────
const T = {
  bg:       "var(--bg)",
  surface:  "var(--surface)",
  surface2: "var(--surface2)",
  text:     "var(--text)",
  muted:    "var(--muted)",
  faint:    "var(--faint)",
  border:   "var(--border)",
  rowBd:    "var(--row-bd)",
  teal:     "var(--teal)",
  tealBg:   "var(--teal-bg)",
  tealBd:   "var(--teal-bd)",
  tealDark: "var(--teal-dk)",
  tealHi:   "var(--teal-hi)",
  red:      "var(--red)",
  redBg:    "var(--red-bg)",
  redBd:    "var(--red-bd)",
  amber:    "var(--amber)",
  amberBg:  "var(--amber-bg)",
  amberBd:  "var(--amber-bd)",
  green:    "var(--green)",
  greenBg:  "var(--green-bg)",
  greenBd:  "var(--green-bd)",
  purple:   "var(--purple)",
  purpleBg: "var(--purple-bg)",
  purpleBd: "var(--purple-bd)",
  blue:     "var(--blue)",
  blueBg:   "var(--blue-bg)",
  blueBd:   "var(--blue-bd)",
  slate:    "var(--slate)",
  slateBg:  "var(--slate-bg)",
  slateBd:  "var(--slate-bd)",
  sbBg:     "var(--sb-bg)",
  sbBg2:    "var(--sb-bg2)",
  sbBd:     "var(--sb-bd)",
  sbText:   "var(--sb-text)",
  sbMuted:  "var(--sb-muted)",
  sbFaint:  "var(--sb-faint)",
  sbSig:    "var(--sb-sig)",
  sbSigTx:  "var(--sb-sig-text)",
  mono:     "var(--mono)",
  sans:     "var(--sans)",
};

// Type scale — 10px floor (P19/C3). Stop hand-picking sizes; chips/labels = data.
// Convention: T.faint = decorative marks only (rules, dividers, ellipsis hints);
// any text a user must READ uses T.muted or darker.
const TYPE = { data:10, label:10, body:11, cell:12 };


// ── Scoring ───────────────────────────────────────────────────────────────────
function calcScore({ severity, probability }) {
  // Risk score = Consequence × Probability (pure matrix — no modifiers)
  if (!severity || !probability) return null;
  return severity * probability;
}
// Exact cell-by-cell colour from matrix image (user confirmed):
//   Red:    C5×any | C4×P4 | C4×P5 | C3×P5
//   Green:  C1×any | C2×P1 | C2×P2 | C3×P1
//   Yellow: everything else
function matrixZone(c, p) {
  if (c === 5) return "SIGNIFICANT";
  if (c === 4 && p >= 4) return "SIGNIFICANT";
  if (c === 3 && p === 5) return "SIGNIFICANT";
  if (c === 1) return "Low";
  if (c === 2 && p <= 2) return "Low";
  if (c === 3 && p === 1) return "Low";
  return "MEDIUM";
}
function calcSig(a) {
  // A legal requirement or client/stakeholder requirement (stored as legalThreshold / stakeholderConcern)
  // makes an aspect significant on its own, scored or not
  if (a.legalThreshold === "Y" || a.stakeholderConcern === "Y") return "SIGNIFICANT";
  const score = calcScore(a);
  if (score === null) return null;   // not scored yet
  const c = Math.min(5, Math.max(1, parseInt(a.severity)   || 0));
  const p = Math.min(5, Math.max(1, parseInt(a.probability) || 0));
  if (!c || !p) return null;
  return matrixZone(c, p);
}
function calcOppScore(o) { return (o.envValue||0)*(o.bizValue||0)*(o.feasibility||0); }
// "Scored" = the item has both axes of its matrix, so it can be plotted and ranked. Every matrix,
// register cell, filter and the PDF use these two, so they never disagree about what is unscored.
// A risk needs a consequence and a probability; an opportunity needs an environmental value and a
// feasibility (business value only fills its ring and feeds the numeric Score).
const isAspectScored = a => calcScore(a) !== null;
const isOppScored    = o => !!(o.envValue && o.feasibility);
// The one priority vocabulary: quadrant label + its colors travel together (D7).
// calcOppScore stays as the numeric Score column; it no longer names priority.
function oppQuadrant(o) {
  if (!isOppScored(o)) return { label:"Not scored", c:T.muted, bg:T.surface2, bd:T.border, rank:-1 };
  const hE = o.envValue >= 4, hF = o.feasibility >= 4;
  if (hE && hF)  return { label:"Quick win",    c:T.green,  bg:T.greenBg,  bd:T.greenBd,  rank:3 };
  if (!hE && hF) return { label:"Pursue",       c:T.purple, bg:T.purpleBg, bd:T.purpleBd, rank:2 };
  if (hE && !hF) return { label:"Plan",         c:T.blue,   bg:T.blueBg,   bd:T.blueBd,   rank:1 };
  return                { label:"Deprioritize", c:T.slate,  bg:T.slateBg,  bd:T.slateBd,  rank:0 };
}
// Rings in the risk and opportunity matrices (the user's design artboards R and E). Each item is a 36 px ring with its
// short ref in the centre. Both matrices share one traffic light with its own variables (--ring-*, in index.html and the
// PDF stylesheet): in the light theme the text colours are too close for colour-blind readers, so the rings use steps
// spaced in lightness. Colours go through currentColor so the theme variables work in every browser, and each ring sits
// on a surface-coloured disc so it reads the same on every zone. Each ring is drawn twice, as JSX for the app and as
// markup for the PDF report; a ring without a label is a key swatch
const shortRef = ref => String(ref || "").replace(/^(?:OPP|ASP)-?/i, "");           // "OPP-009" → "009"
// The ref in the centre, squeezed to fit the disc when it runs past three characters
const ringFit = s => s.length > 3 ? { textLength:22, lengthAdjust:"spacingAndGlyphs" } : {};
/** @param {{ s: string, color: string }} props */
function RingLabel({ s, color }) {
  return (
    <text x="18" y="21.5" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor" {...ringFit(s)}
      style={{ color, fontVariantNumeric:"tabular-nums" }}>{s}</text>
  );
}
const ringLabelSvg = (s, color) => '<text x="18" y="21.5" text-anchor="middle" font-size="10" font-weight="600" fill="currentColor"'
  + (s.length > 3 ? ' textLength="22" lengthAdjust="spacingAndGlyphs"' : '')
  + ' style="color:'+color+';font-variant-numeric:tabular-nums">'
  + s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + '</text>';

// Business value (1–5). In the opportunity matrix each ring has five arcs: the filled arcs count the business value, in
// the traffic light for 2–5 with 1 (no benefit to the business, or a cost to it) set apart in grey. A ring without a
// business value has no filled arcs. The matrix, its key, the PDF copy and the form's choices all read from here
const BIZ_VALUE_LABELS = { 1:"None or negative", 2:"Low", 3:"Moderate", 4:"High", 5:"Strategic" };
// The key lists every value, 5 down to 1; a rule above 1 sets it apart from the traffic light
const BIZ_VALUE_KEY = [5, 4, 3, 2, 1].map(v => ({ v, l: v + " " + BIZ_VALUE_LABELS[v], apart: v === 1 }));
const bizValueOf    = o => Math.min(5, Math.max(0, parseInt(o.bizValue) || 0));   // 0 = not scored
const bizValueColor = v => v >= 4 ? "var(--ring-green)" : v === 3 ? "var(--ring-amber)" : v === 2 ? "var(--ring-red)"
                         : v === 1 ? "var(--ring-grey)" : null;                     // null = not scored
const bizValueWords = v => v ? v + " " + BIZ_VALUE_LABELS[v] : "not scored";
// Ring geometry, in a 36-unit box: radius 15, five arcs of 18% of the circle with 2% gaps, drawn as dashes that
// start at 12 o'clock. ringDash(n) draws n arcs and leaves the rest of the circle empty; --ring-track is the empty arcs
const RING_C   = 2 * Math.PI * 15;
const RING_ARC = +(RING_C * 0.18).toFixed(2), RING_GAP = +(RING_C * 0.02).toFixed(2);
const ringDash = n => Array.from({ length: n }, (_, i) => RING_ARC + " " +
  (i < n - 1 || n === 5 ? RING_GAP : +(RING_C - n * RING_ARC - (n - 1) * RING_GAP).toFixed(2))).join(" ");
/** @param {{ bv: number, label?: string, size?: number }} props */
function BizRing({ bv, label, size = 36 }) {
  const c = bizValueColor(bv);
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" style={{ display:"block", flexShrink:0 }}>
      <circle cx="18" cy="18" r="17.5" fill="currentColor" style={{ color:T.surface }}/>
      <g fill="none" strokeWidth="4" transform="rotate(-90 18 18)">
        <circle cx="18" cy="18" r="15" stroke="currentColor" strokeDasharray={ringDash(5)} style={{ color:"var(--ring-track)" }}/>
        {c && <circle cx="18" cy="18" r="15" stroke="currentColor" strokeDasharray={ringDash(bv)} style={{ color:c }}/>}
      </g>
      {label !== undefined && <RingLabel s={label} color={T.text}/>}
    </svg>
  );
}
const bizRingSvg = (bv, label, size) => {
  const c = bizValueColor(bv);
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 36 36" aria-hidden="true">'
    +'<circle cx="18" cy="18" r="17.5" fill="currentColor" style="color:var(--surface)"/>'
    +'<g fill="none" stroke-width="4" transform="rotate(-90 18 18)">'
    +'<circle cx="18" cy="18" r="15" stroke="currentColor" stroke-dasharray="'+ringDash(5)+'" style="color:var(--ring-track)"/>'
    +(c ? '<circle cx="18" cy="18" r="15" stroke="currentColor" stroke-dasharray="'+ringDash(bv)+'" style="color:'+c+'"/>' : '')
    +'</g>'
    +(label === undefined ? '' : ringLabelSvg(label, "var(--text)"))
    +'</svg>';
};

// Significance (the risk matrix). The ring takes the aspect's significance colour, in the same traffic light; a dashed
// ring is Info (no action); a corner dot marks a legal or client/stakeholder requirement, which makes the aspect
// significant whatever its cell. Radius 14.5, stroke 3 and the dot at the top right, as in the design
/** @type {Record<string, string>} */
const SIG_RING  = { SIGNIFICANT:"var(--ring-red)", MEDIUM:"var(--ring-amber)", Low:"var(--ring-green)" };
/** @type {Record<string, string>} */
const SIG_WORDS = { SIGNIFICANT:"Significant", MEDIUM:"Medium", Low:"Low" };
// No significance (the key's Info swatch) draws neutral grey: an Info ring keeps its own colour, so only the dash says Info
const sigRingColor = sig => SIG_RING[sig] || "var(--ring-grey)";
const RISK_DASH = "4.5 " + +(2 * Math.PI * 14.5 / 13 - 4.5).toFixed(2);           // 13 even dashes round the ring
const riskReqWords = a => {
  const r = [a.legalThreshold === "Y" && "legal", a.stakeholderConcern === "Y" && "client/stakeholder"].filter(Boolean);
  return r.length ? r.join(" and ") + " requirement" : "";
};
// The key: the three colours, then the dash (in grey) and the corner dot below a rule
const RISK_RING_KEY = [
  { l:"Significant", sig:"SIGNIFICANT", info:false, req:false, apart:false },
  { l:"Medium",      sig:"MEDIUM",      info:false, req:false, apart:false },
  { l:"Low",         sig:"Low",         info:false, req:false, apart:false },
  { l:"Info, no action",                         sig:"",            info:true,  req:false, apart:true  },
  { l:"Legal or client/stakeholder requirement", sig:"SIGNIFICANT", info:false, req:true,  apart:false },
];
/** @param {{ sig: string, info: boolean, req: boolean, label?: string, size?: number }} props */
function RiskRing({ sig, info, req, label, size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" style={{ display:"block", flexShrink:0 }}>
      <circle cx="18" cy="18" r="16" fill="currentColor" style={{ color:T.surface }}/>
      <circle cx="18" cy="18" r="14.5" fill="none" stroke="currentColor" strokeWidth="3"
        strokeDasharray={info ? RISK_DASH : undefined} style={{ color:sigRingColor(sig) }}/>
      {label !== undefined && <RingLabel s={label} color={info ? T.muted : T.text}/>}
      {req && <circle cx="30" cy="6" r="6" fill="currentColor" style={{ color:T.surface }}/>}
      {req && <circle cx="30" cy="6" r="4.5" fill="currentColor" style={{ color:SIG_RING.SIGNIFICANT }}/>}
    </svg>
  );
}
const riskRingSvg = (sig, info, req, label, size) =>
  '<svg width="'+size+'" height="'+size+'" viewBox="0 0 36 36" aria-hidden="true">'
  +'<circle cx="18" cy="18" r="16" fill="currentColor" style="color:var(--surface)"/>'
  +'<circle cx="18" cy="18" r="14.5" fill="none" stroke="currentColor" stroke-width="3"'
  +(info ? ' stroke-dasharray="'+RISK_DASH+'"' : '')+' style="color:'+sigRingColor(sig)+'"/>'
  +(label === undefined ? '' : ringLabelSvg(label, info ? "var(--muted)" : "var(--text)"))
  +(req ? '<circle cx="30" cy="6" r="6" fill="currentColor" style="color:var(--surface)"/>'
    +'<circle cx="30" cy="6" r="4.5" fill="currentColor" style="color:'+SIG_RING.SIGNIFICANT+'"/>' : '')
  +'</svg>';
function snapKg(phase) {
  // Works for both GhgPhase and legacy GhgSnapshot
  if (!phase) return {identified:0, actual:0};
  const lines = phase.lines||[];
  const reduction = l => parseFloat(l.reduction||l.qty||0);
  return {
    identified: lines.filter(l=>l.savingType!=="actual").reduce((s,l)=>s+reduction(l)*(parseFloat(l.cf)||0),0),
    actual:     lines.filter(l=>l.savingType==="actual" ).reduce((s,l)=>s+reduction(l)*(parseFloat(l.cf)||0),0),
  };
}
function calcGhgTotal(o) {
  // Biggest identified saving across all ghgPhases = canonical reportable value
  const phases = o.ghgPhases||o.ghgSnapshots||[]; // support both formats
  if (phases.length===0) return null;
  const maxId = Math.max(...phases.map(p=>snapKg(p).identified));
  return maxId>0 ? maxId : null;
}

// ── Scope savings breakdown ───────────────────────────────────────────────────
function calcScopeSavings(o) {
  const phases = o.ghgPhases||o.ghgSnapshots||[];
  if (!phases.length) return {s1:0, s2:0, s3:0};
  // sum across ALL phases (max-identified already done by calcGhgTotal; here we want per-scope total)
  const allLines = phases.flatMap(ph=>ph.lines||[]);
  const red = l => parseFloat(l.reduction||l.qty||0);
  const s1 = allLines.filter(l=>(l.scope||l.id||"").includes("Scope 1")||(l.id||"").startsWith("s1"))
    .reduce((s,l)=>s+red(l)*(parseFloat(l.cf)||0),0);
  const s2 = allLines.filter(l=>(l.scope||l.id||"").includes("Scope 2")||(l.id||"").startsWith("s2"))
    .reduce((s,l)=>s+red(l)*(parseFloat(l.cf)||0),0);
  const s3 = allLines.filter(l=>(l.scope||l.id||"").includes("Scope 3")||(l.id||"").startsWith("s3"))
    .reduce((s,l)=>s+red(l)*(parseFloat(l.cf)||0),0);
  return {s1, s2, s3};
}
function calcPortfolioScopeSavings(opps) {
  return (opps||[]).reduce((acc,o)=>{
    const {s1,s2,s3} = calcScopeSavings(o);
    return {s1:acc.s1+s1, s2:acc.s2+s2, s3:acc.s3+s3};
  }, {s1:0,s2:0,s3:0});
}

function inferOppType(oppText) {
  if (!oppText) return "";
  const lower = oppText.toLowerCase();
  return OPP_TYPES.find(t => lower.startsWith(t.toLowerCase())) || "";
}

// ── Templates ─────────────────────────────────────────────────────────────────
// Scoring starts unset: 0 / "" mean "not scored yet" everywhere (calcScore → null), never "lowest".
// Status starts unset too: the user picks Action or Info before saving (aspectMissing).
const emptyAspect = () => ({
  phase:"", area:"", activity:"", aspect:"", condition:"Normal",
  isAbnormal:false, abnormalType:"", abnormalDesc:"",
  impact:"", receptors:"", recSensitivity:"", scale:"",
  severity:0, probability:0, duration:"",
  legalThreshold:"", stakeholderConcern:"",
  control:"", legalRef:"", legalRefExtra:"", owner:"", status:"", _color:"",
  createdAt:"", updatedAt:""
});
// ── GHG saving calculation lines (based on Norwegian EPCIC calculation framework) ─
const GHG_LINES = [
  // Scope 1 — Direct emissions to air
  { id:"s1_co2",   scope:"Scope 1", group:"Direct emission to air",   type:"CO2",                           unit:"kg",  cfDefault:1,    cfFixed:true  },
  { id:"s1_nox",   scope:"Scope 1", group:"Direct emission to air",   type:"NOx",                           unit:"kg",  cfDefault:296,  cfFixed:true  },
  { id:"s1_ch4",   scope:"Scope 1", group:"Direct emission to air",   type:"CH4",                           unit:"kg",  cfDefault:28,   cfFixed:true  },
  { id:"s1_nmvoc", scope:"Scope 1", group:"Direct emission to air",   type:"nmVOC",                         unit:"kg",  cfDefault:"",   cfFixed:false },
  { id:"s1_chem",  scope:"Scope 1", group:"Direct emission to air",   type:"Other (e.g. chemicals)",        unit:"kg",  cfDefault:"",   cfFixed:false },
  { id:"s1_refr",  scope:"Scope 1", group:"Direct emission to air",   type:"Other (e.g. refrigerants / GWP gases)", unit:"kg",  cfDefault:"",   cfFixed:false },
  { id:"s1_other", scope:"Scope 1", group:"Direct emission to air",   type:"Other",                         unit:"kg",  cfDefault:"",   cfFixed:false },
  // Scope 2 — Energy
  { id:"s2_elec",  scope:"Scope 2", group:"Reduction energy consumption", type:"Reduction in energy consumption", unit:"kWh", cfDefault:0.57, cfFixed:true },
  // Scope 3 Cat 1 — Material: by saving (reuse, then simplified design), steel before other material.
  // The table shows rows in this order whatever order a saved phase holds them in.
  { id:"s3_steel_reuse",   scope:"Scope 3 Cat 1", group:"Reduction in material", type:"Reuse of material (Steel)",                 unit:"kg", cfDefault:2,   cfFixed:true  },
  { id:"s3_other_reuse",   scope:"Scope 3 Cat 1", group:"Reduction in material", type:"Reuse of material (other material)",         unit:"kg", cfDefault:1.5, cfFixed:true  },
  { id:"s3_steel_simp",    scope:"Scope 3 Cat 1", group:"Reduction in material", type:"Simplified design (Steel)",                  unit:"kg", cfDefault:2,   cfFixed:true  },
  { id:"s3_other_simp",    scope:"Scope 3 Cat 1", group:"Reduction in material", type:"Simplified design (other material)",         unit:"kg", cfDefault:1.5, cfFixed:true  },
  // Scope 3 Cat 4 — Transport (GHG_SCOPE_INFO below describes each scope for the table)
  { id:"s3t_mat",   scope:"Scope 3 Cat 4", group:"Transportation", type:"Material",                         unit:"kg",  cfDefault:"",  cfFixed:false },
  { id:"s3t_add",   scope:"Scope 3 Cat 4", group:"Transportation", type:"Added / modified systems needed",  unit:"",    cfDefault:"",  cfFixed:false },
];
// What each scope of the savings table means (GHG Protocol): a caption under its label, and a
// fuller sentence on hover
const GHG_SCOPE_INFO = {
  "Scope 1":       { short:"Direct emissions",
                     long:"Direct emissions from sources the project owns or controls, e.g. turbines, boilers, flaring, venting and leaks" },
  "Scope 2":       { short:"Indirect: purchased energy",
                     long:"Indirect emissions from producing the electricity, heat, steam or cooling the project buys" },
  "Scope 3 Cat 1": { short:"Value chain: purchased goods & services",
                     long:"Value chain, category 1: emissions from producing the goods and materials the project buys, e.g. steel" },
  "Scope 3 Cat 4": { short:"Value chain: upstream transport",
                     long:"Value chain, category 4: transport of purchased goods to the project in vehicles the project does not own" },
};

const emptyOpp = () => ({
  type:"", materiality:"Both", phase:"",
  description:"", envBenefit:"", bizBenefit:"", techBenefit:"",
  envValue:0, bizValue:0, feasibility:0,   // 0 = not scored yet
  owner:"", _color:"",
  createdAt:"", updatedAt:"",
  // Savings estimate is quantitative only. qualPhases is kept so notes saved by earlier
  // versions stay readable; nothing writes to it any more.
  qualPhases: [],   // [{id, label, date, note}] — read-only legacy
  ghgPhases:  [],   // [{id, label, date, note, lines:[]}]
  // lines shape: {id, custom, scope, type, unit, reduction, baseline, cf, ref, savingType, added?}
  // custom:false = standard GHG_LINES row; added:true = a standard row added from the full table,
  // shown beside the rows of the opportunity's type. custom:true = a free row from earlier versions:
  // still shown and edited, no longer added.
});

// A standard savings row as a phase stores it
const ghgLineRow = l => ({ id:l.id, custom:false, scope:l.scope, type:l.type, unit:l.unit,
                           reduction:"", baseline:"", cf:l.cfDefault, ref:"", savingType:"identified" });

// ── GhgPhase factory ──────────────────────────────────────────────────────────
const emptyGhgPhase = (label, fromPhase) => ({
  id: "ghgp_"+Date.now(),
  label: label||"Phase 1",
  date: new Date().toISOString(),
  note: "",
  lines: fromPhase
    ? JSON.parse(JSON.stringify(fromPhase.lines))
    : GHG_LINES.map(ghgLineRow)
});

// ── Migration: any saved format → current format ──────────────────────────────
const migrateOpp = (base) => {
  // Already migrated
  if ((base.ghgPhases||[]).length > 0 || (base.qualPhases||[]).length > 0)
    return { ghgPhases: base.ghgPhases||[], qualPhases: base.qualPhases||[] };

  // From ghgSnapshots[] format (v2→v3)
  if ((base.ghgSnapshots||[]).length > 0) {
    const ghgPhases = base.ghgSnapshots.map(snap => ({
      id: snap.id||("ghgp_"+Date.now()),
      label: snap.label||"Phase",
      date: snap.date||new Date().toISOString(),
      note: snap.note||"",
      lines: [
        // standard lines: rename qty→reduction, drop custom:false implied
        ...(snap.lines||[]).map(l=>({
          id:l.id, custom:false, scope:l.scope||"", type:l.type||"",
          unit:l.unit||"", reduction:l.qty||l.reduction||"",
          baseline:l.baseline||"", cf:l.cf||"", ref:l.ref||"",
          savingType:l.savingType||"identified"
        })),
        // custom rows: merge in with custom:true
        ...(snap.customRows||[]).map(r=>({
          id:r.uid||("c_"+Date.now()), custom:true,
          scope:r.scope||"", type:r.type||"", unit:r.unit||"kg",
          reduction:r.qty||r.reduction||"", baseline:r.baseline||"",
          cf:r.cf||"", ref:r.ref||"", savingType:r.savingType||"identified"
        }))
      ]
    }));
    return { ghgPhases, qualPhases: base.qualPhases||[] };
  }

  // From raw ghgLines[] format (v1)
  const oldLines = base.ghgLines||[];
  const oldCustom = base.customGhgRows||[];
  const hasData = oldLines.some(l=>parseFloat(l.qty||l.reduction)>0) || oldCustom.length>0;
  const hasNote = !!(base.ghgNote||"").trim();
  if (!hasData && !hasNote) return { ghgPhases:[], qualPhases:[] };
  return {
    ghgPhases: [{
      id:"ghgp_migrated", label:"Initial data",
      date: base.createdAt||new Date().toISOString(),
      note: base.ghgNote||"",
      lines: [
        ...GHG_LINES.map(l=>{
          const s = oldLines.find(x=>x.id===l.id);
          return { id:l.id, custom:false, scope:l.scope, type:l.type, unit:l.unit,
                   reduction:s?s.qty||s.reduction||"":"", baseline:s?s.baseline||"":"",
                   cf:(s&&s.cf!=="")?s.cf:l.cfDefault, ref:s?s.ref||"":"",
                   savingType:s&&s.savingType!=="superseded"?s.savingType:"identified" };
        }),
        ...oldCustom.map(r=>({
          id:r.uid||("c_"+Date.now()), custom:true,
          scope:r.scope||"", type:r.type||"", unit:r.unit||"kg",
          reduction:r.qty||r.reduction||"", baseline:r.baseline||"",
          cf:r.cf||"", ref:r.ref||"",
          savingType:(r.savingType||"").replace("superseded","identified")||"identified"
        }))
      ]
    }],
    qualPhases: []
  };
};

const newProject = () => {
  const ts = Date.now();
  return {
    id: ts.toString(),
    projectId: "PRJ-"+ts.toString().slice(-5),
    name:"", company:"", contract:"", type:"", phase:"",
    createdAt: new Date().toISOString(),
    aspects:[], opportunities:[], changelog:[]
  };
};
// Whether a project holds work that importing a file over it would throw away: register entries, workshop
// sessions, edited waste streams, the budget, BAT answers or flags, Screening skips or legal-reference notes
const projectHasWork = p => [p.aspects, p.opportunities, p.attendeeSessions, p.wasteRows, p.footprint, p.footprintEntries,
  p.footprintSummary, p.footprintMeta, p.footprintCorOverrides, p.batAssessments, p.batFlags, p.screeningSkips, p.legalRefNotes]
  .some(v => Array.isArray(v) ? v.length > 0 : v != null && typeof v === "object" && Object.keys(v).length > 0);

// Bulk actions used to store the change log as an item of itself: an array holding a copy of every
// earlier entry, with the bulk entry last. The Changes tab cannot show such an item, so the bulk
// change was hidden. This puts back the entry each one was meant to add (the copies before it are
// entries the log already has) and keeps anything else as it is. Used on load and on import.
const repairNestedChangelog = (log) => {
  if (!Array.isArray(log)) return { log, recovered:0 };
  let recovered = 0;
  const fixed = log.map(e => {
    const last = Array.isArray(e) ? e[e.length-1] : null;
    if (last && typeof last === "object" && !Array.isArray(last)) { recovered++; return last; }
    return e;
  });
  return { log: recovered ? fixed : log, recovered };
};

// ── Shared styles ─────────────────────────────────────────────────────────────
const iw = { width:"100%", boxSizing:"border-box" };

function sigStyle(sig) {
  const c = sig==="SIGNIFICANT" ? {bg:T.redBg,   c:T.red,   bd:T.redBd}
           : sig==="MEDIUM"      ? {bg:T.amberBg, c:T.amber, bd:T.amberBd}
           :                      {bg:T.greenBg, c:T.green, bd:T.greenBd};
  return { fontFamily:T.mono, fontSize:10, fontWeight:500, padding:"2px 7px", borderRadius:3,
           display:"inline-block", background:c.bg, color:c.c, border:"1px solid "+c.bd, letterSpacing:"0.03em" };
}
function condStyle(cd) {
  const c = cd==="Emergency" ? {bg:T.redBg,   c:T.red}
           : cd==="Abnormal" ? {bg:T.amberBg, c:T.amber}
           :                    {bg:T.greenBg, c:T.green};
  return { fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, padding:"2px 6px", borderRadius:3,
           display:"inline-block", background:c.bg, color:c.c, letterSpacing:"0.05em", textTransform:"uppercase" };
}

const FLD_LABEL = { fontFamily:T.mono, fontSize:10, color:T.muted, display:"block", marginBottom:5,
                    letterSpacing:"0.05em", textTransform:"uppercase" };
// Form grid columns: n columns on a wide screen, fewer (down to one) in a narrow window, none narrower
// than min px unless the grid itself is, so a single column never runs off the edge. Cells that should
// span the row use gridColumn "1 / -1" (Fld's `wide`).
// gap = the grid's column gap in px, which the track minimum leaves room for
const formCols = (n, min, gap = 14) => `repeat(auto-fit, minmax(min(100%, max(${min}px, calc((100% - ${(n - 1) * gap}px) / ${n}))), 1fr))`;
// Equal columns that step through the given counts only, most first (4, 2 or 5, 3, 2, 1 say), so the rows come out
// as even as those counts allow: the most columns of the list whose boxes get at least min px each. A count's share
// of the row is the column minimum from where that count fits down to where the next takes over, picked by clamp():
// its middle term is negative above the count's threshold and huge below it. gap = the grid's column gap in px
const stepCols = (counts, min, gap) => {
  const share = n => n === 1 ? "100%" : `(100% - ${(n - 1) * gap}px) / ${n}`;
  const track = counts.slice(0, -1).reduceRight(
    (fewer, n) => `clamp(${share(n)}, (${n * min + (n - 1) * gap}px - 100%) * 100000, ${fewer})`, share(counts[counts.length - 1]));
  return `repeat(auto-fit, minmax(${track}, 1fr))`;
};
// The Dashboard's four number boxes, 8 px apart: four in a row, or two by two, never three and one. A box needs
// about 118 px (for 'OPPORTUNITIES ›'), so four sit in a row from 496 px
const KPI_COLS = stepCols([4, 2], 118, 8);
// Waste Handling's five number cards: a card needs about 140 px to keep '17 727,7 t' on one line beside its 'i'.
// Two to a row leaves the fifth card on a row of its own, which still beats five cards one above the other
const WASTE_KPI_COLS = stepCols([5, 3, 2, 1], 140, 8);
// A form's save row stays in view at the bottom of the scroll area (the project view's data-scrollbox)
const SAVE_ROW = { position:"sticky", bottom:0, zIndex:5, display:"flex", justifyContent:"flex-end", alignItems:"center",
  gap:8, flexWrap:"wrap", padding:"10px 0", marginTop:4, background:T.bg, borderTop:"1px solid "+T.border };
// A read-only value from the screening template (category, guide words), in the same box in both forms
const RefBox = ({ children, style }) => (
  <div style={{ border:"1px solid "+T.border, borderRadius:6, background:T.surface2, padding:"6px 10px",
                fontSize:12, lineHeight:1.5, boxSizing:"border-box", color:children ? T.text : T.faint, ...style }}>
    {children || "—"}
  </div>
);
function Fld({ label, children, wide, style }) {
  return (
    <div style={{ ...(wide ? {gridColumn:"1 / -1"} : {}), ...style }}>
      <label style={FLD_LABEL}>{label}</label>
      {children}
    </div>
  );
}
function Card({ children, style, accent }) {
  return (
    <div style={{ background:T.surface, borderRadius:8, border:"1px solid "+T.border,
                  borderLeft: accent ? "3px solid "+accent : undefined, padding:"1.25rem", ...style }}>
      {children}
    </div>
  );
}
function SectionLabel({ children }) {
  return <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, color:T.muted,
                     letterSpacing:"0.1em", textTransform:"uppercase", margin:"0 0 12px" }}>{children}</p>;
}

// One underline sub-tab treatment (E1): teal active, muted inactive, 2px underline, no pill styling.
// tabs: [{ id, label, warn? }] — warn tints an inactive tab amber (e.g. Errors count).
function SubTabs({ tabs, active, onChange, style }) {
  return (
    <div role="tablist" style={{ display:"flex", flexWrap:"wrap", borderBottom:"2px solid "+T.border, ...style }}>
      {tabs.map(tb => {
        const on = active === tb.id;
        return (
          <button key={tb.id} role="tab" aria-selected={on} onClick={()=>onChange(tb.id)}
            style={{ padding:"7px 18px", fontSize:12, cursor:"pointer", border:"none", background:"transparent",
              fontFamily:T.sans, fontWeight:500, whiteSpace:"nowrap",
              borderBottom:"2px solid "+(on?T.teal:"transparent"), marginBottom:"-2px",
              color: on ? T.teal : (tb.warn ? T.amber : T.muted) }}>
            {tb.label}
          </button>
        );
      })}
    </div>
  );
}
function Btn({ children, onClick, variant="default", size="md", disabled }) {
  const v = {
    default:{ background:T.surface,  color:T.text,   border:"1px solid "+T.border },
    primary:{ background:T.teal,     color:"#fff",   border:"none" },
    purple: { background:T.purple,   color:"#fff",   border:"none" },
    danger: { background:"transparent", color:T.red, border:"1px solid "+T.redBd },
    ghost:  { background:"transparent", color:T.muted, border:"none" },
  }[variant] || {};
  const s = { sm:{padding:"4px 10px",fontSize:11}, md:{padding:"7px 14px",fontSize:12}, lg:{padding:"9px 18px",fontSize:13} }[size];
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ borderRadius:6, cursor:disabled?"not-allowed":"pointer", fontFamily:T.sans,
               fontWeight:500, opacity:disabled?0.45:1, ...v, ...s }}>
      {children}
    </button>
  );
}

// ── Theme toggle button ───────────────────────────────────────────────────────
function ThemeToggle({ isDark, onToggle }) {
  return (
    <button onClick={onToggle} title={isDark?"Switch to light theme":"Switch to dark theme"}
      style={{ background:"transparent", border:"1px solid var(--sb-bd)", borderRadius:5,
               cursor:"pointer", padding:"5px 8px", display:"flex", alignItems:"center", gap:6,
               color:"var(--sb-muted)", fontFamily:T.mono, fontSize:TYPE.data }}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        {isDark
          ? <><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></>
          : <><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></>}
      </svg>
      {isDark?"Light":"Dark"}
    </button>
  );
}

// ── Shared aspect field-set — create (screening) and edit render the SAME fields (D2).
// The fuller of the two forms: includes Receptor sensitivity / Scale / Duration.
// Flow-specific bits (header, prefill, submit copy, drawer vs inline) stay in the callers.
// Multi-select phase chips, shared by the risk and opportunity forms.
// The stored value is the selected phases joined with commas, e.g. "Engineering,Construction".
function PhaseChips({ value, onChange }) {
  const cur = (value||"").split(",").filter(Boolean);
  return (
    <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
      {PHASES.map(p => {
        const active = cur.includes(p);
        return (
          <button key={p} type="button" aria-pressed={active}
            onClick={() => onChange((active ? cur.filter(x=>x!==p) : [...cur, p]).join(","))}
            style={{ padding:"4px 10px", borderRadius:12, fontSize:11,
              cursor:"pointer", border:"1px solid "+(active ? T.tealBd : T.border),
              background: active ? T.tealBg : "transparent",
              color: active ? T.teal : T.muted, fontWeight: active ? 600 : 400,
              fontFamily:"var(--sans,system-ui)" }}>
            {p}
          </button>
        );
      })}
    </div>
  );
}

// Phases as short chips for the register tables (full name on hover), "—" when none is set.
const PHASE_ABBR = {"Engineering":"Eng","Procurement":"Pro","Construction":"Con","Installation":"Ins","Commissioning":"Com","Operations & Maintenance":"O&M","Decommissioning":"Dec"};
function PhaseAbbrChips({ value }) {
  const phases = (value||"").split(",").map(p=>p.trim()).filter(Boolean);
  if (!phases.length) return <span style={{ color:T.faint }}>—</span>;
  return (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(2, auto)", gap:2, width:"fit-content" }}>
      {phases.map(p => (
        <span key={p} title={p} style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"1px 5px",
          borderRadius:3, background:T.slateBg, color:T.slate, textAlign:"center" }}>
          {PHASE_ABBR[p]||p.slice(0,3)}
        </span>
      ))}
    </div>
  );
}
// Shown wherever a significance or priority would be, while an item has no scores yet.
const NotScored = () => (
  <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 7px", borderRadius:3, whiteSpace:"nowrap",
                 background:T.surface2, color:T.muted, border:"1px dashed "+T.border }}>Not scored</span>
);

// A description is compulsory on both registers: nothing is saved without one. A risk also needs a
// status: a new one starts with neither Action nor Info. An Action risk also needs its consequence,
// probability, key control measure and owner; an Info risk nothing more. A status from before the
// Action / Info switch (Open, Closed…) is left as it is. The aspect text itself comes from the guide
// word and is not edited in the form.
function aspectMissing(f) {
  const blank = v => !String(v || "").trim();
  const need = [["description", blank(f.impact)], ["status", blank(f.status)]];
  if (f.status === "Action") need.push(["consequence", !f.severity], ["probability", !f.probability],
                                       ["key control measure", blank(f.control)], ["owner", blank(f.owner)]);
  return need.filter(([, missing]) => missing).map(([name]) => name);
}
const aspectIncomplete = f => aspectMissing(f).length > 0;
const RequiredHint = ({ show, children }) => show
  ? <span style={{ fontSize:11, color:T.amber, alignSelf:"center" }}>{children}</span> : null;

// Aspect as the form edits it. Only a record saved before the free-text box existed (it has no
// legalRefExtra field at all) can hold hand-typed references in legalRef: the parts that are not one
// of the guide word's citations, under its shipped or current name, move to the free-text box so they
// are not lost. A record saved since keeps its own text in legalRefExtra, and its legalRef is just the
// citation names at the time, refreshed on save, so a later rename is never mistaken for typing.
function aspectForForm(aspect) {
  const f = { ...emptyAspect(), ...aspect };
  const item = riskItemById(f._screeningId);
  if (item && f.legalRef && !(aspect && "legalRefExtra" in aspect)) {
    const known = new Set(legalCitationsFor(item, readLegalOverrides()).flatMap(c => [c.name, c.baselineName]));
    f.legalRefExtra = parseLegalRef(f.legalRef).filter(p => !known.has(p.cite))
      .map(p => p.cite + (p.qualifier ? " ("+p.qualifier+")" : "")).join("; ");
  }
  return f;
}
// Aspect as it is stored: a guide-word aspect carries the current citation list as text.
function aspectForSave(f) {
  const item = riskItemById(f._screeningId);
  return item ? { ...f, legalRef: legalRefText(legalCitationsFor(item, readLegalOverrides())) } : f;
}

// Legal references of a risk. A guide-word aspect shows the same citations, names, links and
// project notes as Screening → Legal references (legal = { notes, setNote }); anything else
// keeps the single free-text box. Free text about a legal or client requirement (legalRefExtra)
// sits with the requirement flags under Significance scoring.
function LegalRefsField({ form, set, legal }) {
  const [overrides] = useState(readLegalOverrides);
  const [openKey, setOpenKey] = useState(null);
  const item = riskItemById(form._screeningId);
  if (!item) return (
    <Fld label="Legal / regulatory reference" wide>
      <input value={form.legalRef||""} onChange={e=>set("legalRef",e.target.value)} placeholder="e.g. Forurensningsloven s.7, OSPAR" style={iw}/>
    </Fld>
  );
  const cits  = legalCitationsFor(item, overrides);
  const notes = (legal && legal.notes) || {};
  return (
    <Fld label="Legal / regulatory references" wide>
      <div style={{ border:"1px solid "+T.border, borderRadius:6, background:T.surface }}>
        {cits.length === 0 && (
          <p style={{ margin:0, padding:"8px 10px", fontSize:12, color:T.muted }}>No legal reference is listed for this guide word.</p>
        )}
        {cits.map((c, i) => (
          <div key={c.key} style={{ padding:"7px 10px", borderTop: i ? "1px solid "+T.rowBd : "none",
                                    display:"flex", flexDirection:"column", gap:4 }}>
            <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
              {c.url ? (
                <a href={c.url} target="_blank" rel="noopener noreferrer" title={c.url}
                  style={{ fontFamily:T.mono, fontSize:11.5, color:T.teal, textDecoration:"none",
                           borderBottom:"1px solid "+T.tealBd }}>
                  {c.name}
                </a>
              ) : (
                <span style={{ fontFamily:T.mono, fontSize:11.5, color:T.muted }}>{c.name}</span>
              )}
              {c.qualifier && (
                <span style={{ fontSize:TYPE.data, fontWeight:700, padding:"1px 6px", borderRadius:3,
                  background:c.tag==="m"?T.redBg:c.tag==="bp"?T.tealBg:T.slateBg,
                  color:c.tag==="m"?T.red:c.tag==="bp"?T.teal:T.slate }}>
                  {c.qualifier}
                </span>
              )}
              {legalRefTitle(c.baselineName) && (
                <span style={{ fontSize:11, color:T.muted }}>{legalRefTitle(c.baselineName)}</span>
              )}
              {legal && (
                <button type="button" className="hit" onClick={()=>setOpenKey(k=>k===c.key?null:c.key)}
                  aria-label={(notes[c.key]?"Edit note for ":"Add note for ")+c.name}
                  style={{ padding:"2px 8px", fontSize:10, fontWeight:600, borderRadius:5, cursor:"pointer",
                           fontFamily:T.sans, border:"1px solid "+(notes[c.key]?T.purpleBd:T.border),
                           background:notes[c.key]?T.purpleBg:"transparent",
                           color:notes[c.key]?T.purple:T.muted }}>
                  {notes[c.key] ? "Note ✓" : "+ Note"}
                </button>
              )}
            </div>
            {legal && openKey === c.key && (
              <textarea value={notes[c.key]||""} onChange={e=>legal.setNote(c.key, e.target.value)} rows={2}
                placeholder="Note for this project only — e.g. why this does or doesn't apply here"
                style={{ width:"100%", boxSizing:"border-box", fontSize:12, padding:"5px 8px",
                         border:"1px solid "+T.purpleBd, borderRadius:5, background:T.surface, color:T.text,
                         fontFamily:T.sans, resize:"vertical" }}/>
            )}
            {openKey !== c.key && notes[c.key] && (
              <p style={{ margin:0, fontSize:11, color:T.purple, fontStyle:"italic", lineHeight:1.4 }}>{notes[c.key]}</p>
            )}
          </div>
        ))}
      </div>
    </Fld>
  );
}

// Potential environmental impacts per risk guide word (RISK_CATEGORIES item id → short prompts),
// listed beside the description in the risk form the way the opportunity form lists its guide words.
// Empty until the list is supplied; the box then shows the impacts for the risk's guide word.
const RISK_IMPACTS = {};
function RiskImpactPrompts({ id }) {
  const items = RISK_IMPACTS[id] || [];
  return (
    <div style={{ minHeight:60, maxHeight:190, overflowY:"auto", boxSizing:"border-box", marginBottom:5,
                  border:"1px solid "+T.border, borderRadius:6, background:T.surface2, padding:"8px 10px" }}>
      {items.length > 0 && (
        <ul style={{ margin:0, paddingLeft:16 }}>
          {items.map((t, i) => <li key={i} style={{ fontSize:12, color:T.text, lineHeight:1.5, marginBottom:2 }}>{t}</li>)}
        </ul>
      )}
    </div>
  );
}

// The guide words of the Screening row a risk was made from (the row's hint; its sub-category is the
// activity area). Read-only, from the template. A risk without a guide word shows its own activity text.
function RiskGuideWords({ form }) {
  const item = riskItemById(form._screeningId);
  return <RefBox>{item ? item.hint : form.activity}</RefBox>;
}

// The Screening category of a risk: its guide word's category, or for an older risk without one, the
// category with its colour; null when neither is known. The register's Category column uses its name.
function riskCategoryFor(a) {
  const byItem = a._screeningId && RISK_CATEGORIES.find(c => c.items.some(i => i.id === a._screeningId));
  return byItem || (a._color && RISK_CATEGORIES.find(c => c.color === a._color)) || null;
}
const riskCategoryOf = a => { const c = riskCategoryFor(a); return c ? c.cat : null; };

// A read-only Category box in its Screening colour (a COLOR_MAP key), tinted and edged like the
// category's header in Screening. The words take the colour's text shade, which contrasts more with
// the tint than the heading shade does (darker in the light theme, lighter in the dark one). The plain box with "—" when there is no category. Either is a
// tag as wide as its text (a long name wraps inside the form), not a full-width banner.
const TAG_FIT = { width:"fit-content", maxWidth:"100%" };
function CategoryBox({ label, color }) {
  const col = label ? COLOR_MAP[color] : null;
  if (!col) return <RefBox style={TAG_FIT}>{label}</RefBox>;
  return (
    <div style={{ border:"1px solid "+col.border, borderLeft:"3px solid "+col.head, borderRadius:6, background:col.bg,
                  padding:"6px 10px", fontSize:12, fontWeight:600, lineHeight:1.5, boxSizing:"border-box", color:col.text, ...TAG_FIT }}>
      {label}
    </div>
  );
}

// One choice as a row of pill buttons, the chosen one in its colour: options are
// { value, label, tone:{c,bg,bd}, title? }. With showSaved, a stored value that is none of the options
// shows as an extra chosen pill (neutral), so the form never hides what is saved; picking another
// option replaces it.
function PillSwitch({ label, options, value, onChange, showSaved }) {
  const shown = showSaved && value && !options.some(o => o.value === value)
    ? [...options, { value, label:value, tone:{ c:T.slate, bg:T.slateBg, bd:T.slateBd } }] : options;
  return (
    <div role="group" aria-label={label} style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
      {shown.map(o => {
        const on = value === o.value, c = o.tone;
        return (
          <button key={o.value} type="button" aria-pressed={on} title={o.title} onClick={() => onChange(o.value)}
            style={{ padding:"4px 14px", fontSize:11, borderRadius:12, cursor:"pointer", fontFamily:T.sans,
                     fontWeight:on?600:400, border:"1px solid "+(on?c.bd:T.border),
                     background:on?c.bg:"transparent", color:on?c.c:T.muted }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Status as an Action / Info switch, with neither chosen on a new risk. An Action risk shows its key
// control measure, legal references and owner, and needs them (see aspectMissing); an Info risk, or
// one with no status yet, hides them, keeping anything entered. A status from before the switch
// (Open, Closed…) shows as a third, chosen button until Action or Info is picked.
const STATUS_PILLS = STATUSES.map(s => ({ value:s, label:s,
  tone: s === "Action" ? { c:T.red, bg:T.redBg, bd:T.redBd } : { c:T.slate, bg:T.slateBg, bd:T.slateBd } }));
const StatusSwitch = ({ value, onChange }) => <PillSwitch label="Status" options={STATUS_PILLS} value={value} onChange={onChange} showSaved/>;

// CSRD materiality of an opportunity, stored as the full option text (the register shows the part
// before the bracket), in the register's colours: inside-out teal, outside-in blue, both purple
const MATERIALITY_PILLS = [
  { value:"Inside-out (positive impact on environment)", label:"Inside-out", title:"Positive impact on environment",
    tone:{ c:T.teal, bg:T.tealBg, bd:T.tealBd } },
  { value:"Outside-in (financial / business benefit)", label:"Outside-in", title:"Financial / business benefit",
    tone:{ c:T.blue, bg:T.blueBg, bd:T.blueBd } },
  { value:"Both", label:"Both", tone:{ c:T.purple, bg:T.purpleBg, bd:T.purpleBd } },
];

// The risk score chip and its label take the colour of the significance, as the opportunity form's
// priority score takes its quadrant's; neutral while the risk is not scored
const SIG_TONE = { SIGNIFICANT:[T.redBg, T.red], MEDIUM:[T.amberBg, T.amber], Low:[T.greenBg, T.green] };
const NO_TONE  = [T.surface2, T.muted];
// One cell of a two-box row: its label and box use the row's two tracks (subgrid), so both boxes start
// level when one label wraps, and in a narrow window each label stays above its own box
const PAIR_CELL = { display:"grid", gridRow:"span 2", gridTemplateRows:"subgrid" };

const AspectFormFields = ({ form, set, legal }) => {
  const score  = calcScore(form);
  const sig    = calcSig(form);
  const action = form.status === "Action";
  const cat    = riskCategoryFor(form);
  // The free-text reference belongs mainly to a Yes on either requirement. Text entered earlier stays
  // visible, and the box stays open while it has focus, so clearing it to retype never removes it.
  const [refFocus, setRefFocus] = useState(false);
  const showReqRef = form.legalThreshold === "Y" || form.stakeholderConcern === "Y"
                  || !!(form.legalRefExtra || "").trim() || refFocus;
  // A Yes on a requirement makes a risk significant before it has a score; the chip then stays at N/A
  const [chipBg, chipC] = score === null ? NO_TONE : SIG_TONE[sig] || NO_TONE;
  const sigC = (SIG_TONE[sig] || NO_TONE)[1];
  const grid2 = { display:"grid", gridTemplateColumns:formCols(2, 260), gap:"10px 14px" };
  return (
    <>
      {/* Sections run: Activity details, Controls & management (Action only), Significance scoring, all with
          the risk's red rail. Scoring is tinted red, as the opportunity form's priority card is tinted teal;
          otherwise colour marks meaning only (status, the result).
          Activity details are laid out like the opportunity form: the description beside the guide word's
          potential impacts, and Status in the last row. Grids drop to one column in a narrow window. */}
      <Card style={{ marginBottom:"1rem" }} accent={T.red}>
        <SectionLabel>Activity details</SectionLabel>
        <div style={grid2}>
          <Fld label="Category" wide><CategoryBox label={cat && cat.cat} color={cat && cat.color}/></Fld>
          <Fld label="Activity area"><input value={form.area} onChange={e=>set("area",e.target.value)} placeholder="e.g. Earthworks" style={iw}/></Fld>
          <Fld label="Guide words"><RiskGuideWords form={form}/></Fld>
          <Fld label="Phase" wide><PhaseChips value={form.phase} onChange={v=>set("phase",v)}/></Fld>
          <div style={{ gridColumn:"1 / -1", display:"grid", gridTemplateColumns:formCols(2, 260), columnGap:14, rowGap:5 }}>
            <div style={PAIR_CELL}>
              <label style={{ ...FLD_LABEL, marginBottom:0 }}>Description — potential environmental impact (required)</label>
              <textarea value={form.impact} onChange={e=>set("impact",e.target.value)} rows={8} aria-required="true"
                placeholder="Describe the impact for this project: what could happen, where, and to what"
                style={{ ...iw, resize:"vertical", display:"block", marginBottom:5 }}/>
            </div>
            <div style={PAIR_CELL}>
              <label style={{ ...FLD_LABEL, marginBottom:0 }}>Potential environmental impacts</label>
              <RiskImpactPrompts id={form._screeningId}/>
            </div>
          </div>
          <Fld label="Status"><StatusSwitch value={form.status} onChange={v=>set("status",v)}/></Fld>
          <Fld label="Abnormal condition">
            <label className="hit" style={{ display:"inline-flex", alignItems:"center", gap:8, cursor:"pointer" }}>
              <input type="checkbox" checked={!!form.isAbnormal}
                onChange={e => { set("isAbnormal", e.target.checked); if (!e.target.checked) { set("abnormalType",""); set("abnormalDesc",""); } }}
                style={{ width:16, height:16, cursor:"pointer", flexShrink:0, accentColor:T.teal }}/>
              <span style={{ fontSize:12, color:T.text }}>Abnormal condition</span>
            </label>
            {form.isAbnormal && (
              <div style={{ marginTop:6, display:"flex", flexDirection:"column", gap:5 }}>
                <select value={form.abnormalType||""} onChange={e=>set("abnormalType",e.target.value)} style={iw}>
                  <option value="">— select type —</option>
                  {ABNORMAL_CONDITIONS.map(c=><option key={c}>{c}</option>)}
                </select>
                <textarea value={form.abnormalDesc||""} onChange={e=>set("abnormalDesc",e.target.value)}
                  rows={2} placeholder="Describe the abnormal condition…" style={{ ...iw, resize:"vertical" }}/>
              </div>
            )}
          </Fld>
        </div>
      </Card>

      {/* Only an Action risk has controls, legal references and an owner, and needs the measure and owner */}
      {action && (
        <Card style={{ marginBottom:"1rem" }} accent={T.red}>
          <SectionLabel>Controls &amp; management</SectionLabel>
          <div style={grid2}>
            <Fld label="Key control measure" wide><textarea value={form.control} onChange={e=>set("control",e.target.value)} rows={3} aria-required="true" style={{ ...iw, resize:"vertical" }}/></Fld>
            <LegalRefsField form={form} set={set} legal={legal}/>
            <Fld label="Owner"><input value={form.owner} onChange={e=>set("owner",e.target.value)} placeholder="Name or role" aria-required="true" style={iw}/></Fld>
          </div>
        </Card>
      )}

      <Card style={{ marginBottom:"1rem", background:T.redBg }} accent={T.red}>
        <SectionLabel>Significance scoring</SectionLabel>
        {/* Every scoring choice starts at "—" (not set); nothing is pre-selected on the user's behalf.
            An Action risk needs C and P (aspectMissing). Cells align at the bottom so the dropdowns stay
            level when a long label wraps in a narrow window. */}
        <div style={{ display:"grid", gridTemplateColumns:formCols(4, 150), gap:"10px 14px", alignItems:"end" }}>
          <Fld label="Consequence (C1–C5)">
            <select value={form.severity||0} onChange={e=>set("severity",+e.target.value)} aria-required={action} style={iw}>
              <option value={0}>—</option>
              {[{v:1,l:"1 — Negligible"},{v:2,l:"2 — Minor"},{v:3,l:"3 — Moderate"},{v:4,l:"4 — Major"},{v:5,l:"5 — Catastrophic"}].map(o=>(
                <option key={o.v} value={o.v}>{o.l}</option>
              ))}
            </select>
          </Fld>
          <Fld label="Probability (P1–P5)">
            <select value={form.probability||0} onChange={e=>set("probability",+e.target.value)} aria-required={action} style={iw}>
              <option value={0}>—</option>
              {[{v:1,l:"1 — Very unlikely (0–1%)"},{v:2,l:"2 — Unlikely (1–5%)"},{v:3,l:"3 — Possible (5–25%)"},{v:4,l:"4 — Likely (25–50%)"},{v:5,l:"5 — Very likely (50–100%)"}].map(o=>(
                <option key={o.v} value={o.v}>{o.l}</option>
              ))}
            </select>
          </Fld>
          {/* Stored as legalThreshold / stakeholderConcern; a Y makes the aspect significant (calcSig) */}
          <Fld label="Legal requirement"><select value={form.legalThreshold||""} onChange={e=>set("legalThreshold",e.target.value)} style={iw}><option value="">—</option><option>N</option><option>Y</option></select></Fld>
          <Fld label="Client/stakeholder requirement"><select value={form.stakeholderConcern||""} onChange={e=>set("stakeholderConcern",e.target.value)} style={iw}><option value="">—</option><option>N</option><option>Y</option></select></Fld>
          {showReqRef && (
            <Fld label="Reference" wide>
              <input value={form.legalRefExtra||""} onChange={e=>set("legalRefExtra",e.target.value)} aria-label="Reference"
                onFocus={() => setRefFocus(true)} onBlur={() => setRefFocus(false)}
                placeholder="e.g. permit condition or client specification (optional)" style={iw}/>
            </Fld>
          )}
        </div>
        <div style={{ display:"grid", gridTemplateColumns:formCols(3, 150), gap:"10px 14px", marginTop:10 }}>
          <Fld label="Receptor sensitivity"><select value={form.recSensitivity||""} onChange={e=>set("recSensitivity",e.target.value)} style={iw}><option value="">—</option>{SENSITIVITIES.map(s=><option key={s}>{s}</option>)}</select></Fld>
          <Fld label="Scale"><select value={form.scale||""} onChange={e=>set("scale",e.target.value)} style={iw}><option value="">—</option>{SCALES.map(s=><option key={s}>{s}</option>)}</select></Fld>
          <Fld label="Duration"><select value={form.duration||""} onChange={e=>set("duration",e.target.value)} style={iw}><option value="">—</option>{DURATIONS.map(d=><option key={d}>{d}</option>)}</select></Fld>
        </div>
        {/* Laid out like the opportunity form's score line: a rule above, the score in a chip, then the result */}
        <div style={{ marginTop:12, paddingTop:10, borderTop:"1px solid "+T.redBd,
                      display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
          <span style={{ fontFamily:T.mono, fontSize:11, color:T.muted }}>Risk score:</span>
          <span style={{ fontFamily:T.mono, fontSize:20, fontWeight:500, padding:"2px 12px", borderRadius:5,
                         background:chipBg, color:chipC }}>{score===null ? "N/A" : score}</span>
          <span style={{ fontSize:12, fontWeight:600, color:sigC }}>{sig || "Not scored"}</span>
          {form.legalThreshold==="Y" && <span style={{ fontFamily:T.mono, fontSize:10, color:T.amber }}>Auto-flagged: legal requirement</span>}
          {form.stakeholderConcern==="Y" && <span style={{ fontFamily:T.mono, fontSize:10, color:T.amber }}>Auto-flagged: client/stakeholder requirement</span>}
        </div>
      </Card>
    </>
  );
};

// What a risk still needs before Save, as the line beside the Save button
const AspectRequiredHint = ({ form }) => {
  const missing = aspectMissing(form);
  return <RequiredHint show={missing.length > 0}>Required: {missing.join(", ")}</RequiredHint>;
};

// ── Aspect form — matches screening form UI ───────────────────────────────────
// legalNotes = project.legalRefNotes. Note edits stay in the form until Save, then travel with the
// aspect as onSave(aspect, noteEdits) so Cancel discards them like every other field.
function AspectForm({ aspect, onSave, onCancel, legalNotes }) {
  const [f, setF] = useState(() => aspectForForm(aspect));
  const [noteEdits, setNoteEdits] = useState({});
  const set = (k, v) => setF(p => ({ ...p, [k]:v }));
  const legal = { notes:{ ...(legalNotes||{}), ...noteEdits }, setNote:(k, v) => setNoteEdits(p => ({ ...p, [k]:v })) };
  const incomplete = aspectIncomplete(f);
  return (
    <div style={{ padding:"1.25rem" }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:"1rem" }}>
        <Btn onClick={onCancel} variant="ghost">← Back</Btn>
        <h3 style={{ margin:0, fontSize:14, fontWeight:600, color:T.red }}>
          {aspect.id ? "Edit risk" : "New risk"}
        </h3>
        {aspect.ref && <span style={{ fontFamily:T.mono, fontSize:11, color:T.teal, fontWeight:500 }}>{aspect.ref}</span>}
      </div>

      <AspectFormFields form={f} set={set} legal={legal}/>
      <div style={SAVE_ROW}>
        <AspectRequiredHint form={f}/>
        <Btn onClick={onCancel}>Cancel</Btn>
        <Btn variant="primary" disabled={incomplete} onClick={()=>onSave(aspectForSave(f), noteEdits)}>{aspect.id?"Save changes":"Save to risks register"}</Btn>
      </div>
    </div>
  );
}

// ── Shared opp helpers ───────────────────────────────────────────────────────

// Determine which GHG lines are relevant based on type / prefillGhgIds
function relevantLines(type, prefillIds) {
  if (prefillIds && prefillIds.length > 0) {
    return GHG_LINES.filter(l => prefillIds.includes(l.id));
  }
  if ((type||"").startsWith("Scope 1")) return GHG_LINES.filter(l=>l.scope==="Scope 1");
  if ((type||"").startsWith("Scope 2")) return GHG_LINES.filter(l=>l.scope==="Scope 2");
  if ((type||"").startsWith("Scope 3")) return GHG_LINES.filter(l=>l.scope==="Scope 3 Cat 1"||l.scope==="Scope 3 Cat 4");
  return GHG_LINES; // all
}

// ── GHG snapshot table (hoisted to module level to prevent input focus loss) ──
// Keyboard-accessible props for a div/tr/span that acts as a button.
// Spread onto the element; supplies role, tab stop, label, and Enter/Space activation.
const clickable = (fn, label) => ({ role:"button", tabIndex:0, "aria-label":label, onClick:fn,
  onKeyDown:e => { if (e.key==="Enter"||e.key===" ") { e.preventDefault(); fn(); } } });

// arm-then-fire confirm: first activation arms (for 4s), second fires; arm(null) cancels
const useArmedConfirm = () => {
  const [armed, setArmed] = useState(null);
  useEffect(() => {
    if (armed == null) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return [armed, setArmed];
};

function GhgSnapTable({ snap, si, editable, visibleScopes, mergedLines, scopeGroups,
                        customForScope, SCOPE_COLORS, thS, tdS, fmt, snapKgFn,
                        onSetLine, onSetCustomRow, onRemoveLine, onDelCustomRow }) {
  const [armedDel, armDel] = useArmedConfirm();  // id of the added or custom row armed for removal
  // × arms, "Sure?" removes: the button an added row and a custom row both end with
  const removeBtn = (id, onRemove, place) => (
    <button type="button" className="hit" aria-label="Remove this row" onClick={()=>{ if(armedDel===id){ armDel(null); onRemove(); } else armDel(id); }}
      style={{fontSize:armedDel===id?10:11,fontWeight:armedDel===id?600:400,minWidth:34,whiteSpace:"nowrap",
        color:T.red,background:"transparent",border:"none",cursor:"pointer",padding:"4px 6px",...place}}>
      {armedDel===id?"Sure?":"×"}</button>
  );
  const t = snapKgFn(snap);  // {identified, actual}
  return (
    <div style={{overflowX:"auto",borderRadius:7,border:"1px solid "+T.border}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:12,fontFamily:T.sans}}>
        <thead>
          <tr style={{background:T.surface2}}>
            <th style={thS}>Scope</th>
            {["Emission / reduction type","Unit","Baseline qty","Reduction qty","CF","Saving (kg CO₂e)","Type","Reference"].map(h=>(
              <th key={h} style={{...thS,textAlign:["Baseline qty","Reduction qty","CF","Saving (kg CO₂e)"].includes(h)?"right":"left"}}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleScopes.flatMap(scope=>{
            const sc2=SCOPE_COLORS[scope]||{bg:T.slateBg,c:T.slate,bd:T.slateBd};
            const slines=scopeGroups[scope]||[];
            const crows=(customForScope||[]).filter(r=>r.scope===scope);
            const totalRows=slines.length+crows.length;   // the scope cell spans the group's rows
            return [
              ...slines.map((l,li)=>{
                const qty=parseFloat(l.reduction||l.qty)||0,cf=parseFloat(l.cf)||0;
                const sav=qty&&cf?qty*cf:null;
                return(
                  <tr key={l.id} style={{borderBottom:"1px solid "+T.rowBd,background:qty>0?sc2.bg:undefined}}>
                    {/* The scope's label with what it means under it (GHG_SCOPE_INFO), shown even for one scope */}
                    {li===0&&<td rowSpan={totalRows} title={(GHG_SCOPE_INFO[scope]||{}).long}
                      style={{padding:"5px 7px",verticalAlign:"top",paddingTop:8,borderBottom:"1px solid "+T.rowBd,
                              borderRight:"1px solid "+T.border,width:82}}>
                      <span style={{fontSize:TYPE.data,fontWeight:700,padding:"2px 6px",borderRadius:3,
                        background:sc2.bg,color:sc2.c,border:"1px solid "+sc2.bd,display:"inline-block",whiteSpace:"nowrap"}}>{scope}</span>
                      {GHG_SCOPE_INFO[scope]&&<div style={{marginTop:4,fontSize:10,lineHeight:1.35,color:T.muted}}>{GHG_SCOPE_INFO[scope].short}</div>}
                    </td>}
                    {/* An added row's × sits at the cell's right edge, level with the name, so it never drops
                        onto a line of its own */}
                    <td style={{padding:"5px 7px",fontSize:12,borderBottom:"1px solid "+T.rowBd,color:T.text,fontWeight:500,
                                ...(editable&&l.added ? {position:"relative",paddingRight:34} : {})}}>
                      {l.type}{editable&&l.added&&removeBtn(l.id,()=>onRemoveLine(si,l.id),
                        {position:"absolute",top:"50%",transform:"translateY(-50%)",right:2})}
                    </td>
                    <td style={{padding:"5px 7px",fontSize:12,borderBottom:"1px solid "+T.rowBd,textAlign:"right",fontFamily:T.mono,fontSize:10,color:T.faint}}>{l.unit}</td>
                    <td style={{padding:"3px 6px",fontSize:12,borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input type="number" min={0} value={l.baseline} onChange={e=>onSetLine(si,l.id,"baseline",e.target.value)}
                        placeholder="—" style={{width:70,textAlign:"right",padding:"3px 6px",fontFamily:T.mono,fontSize:11,
                          border:"1px solid "+T.border,borderRadius:4,background:T.surface,color:T.muted}}/>
                        :<span style={{fontFamily:T.mono,fontSize:11,color:T.muted}}>{l.baseline||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 6px",fontSize:12,borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input type="number" min={0} value={l.reduction||l.qty||""} onChange={e=>onSetLine(si,l.id,"reduction",e.target.value)}
                        placeholder="0" style={{width:80,textAlign:"right",padding:"3px 7px",fontFamily:T.mono,fontSize:12,
                          border:"1px solid "+(qty>0?sc2.bd:T.border),borderRadius:4,
                          background:qty>0?sc2.bg:T.surface,color:qty>0?sc2.c:T.text}}/>
                        :<span style={{fontFamily:T.mono,fontSize:12,fontWeight:qty>0?600:400,color:qty>0?sc2.c:T.faint}}>{l.reduction||l.qty||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 6px",fontSize:12,borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {l.cfFixed?<span style={{fontFamily:T.mono,fontSize:11,color:T.muted}}>{l.cfDefault}</span>
                        :editable?<input type="number" min={0} value={l.cf} onChange={e=>onSetLine(si,l.id,"cf",e.target.value)}
                          placeholder="CF" style={{width:52,textAlign:"right",padding:"3px 5px",fontFamily:T.mono,fontSize:11,
                            border:"1px solid "+T.amberBd,borderRadius:4,background:T.amberBg,color:T.amber}}/>
                          :<span style={{fontFamily:T.mono,fontSize:11,color:l.cf?T.muted:T.faint}}>{l.cf||"—"}</span>}
                    </td>
                    <td style={{padding:"5px 7px",fontSize:12,borderBottom:"1px solid "+T.rowBd,textAlign:"right",fontFamily:T.mono,fontWeight:sav?700:400,color:sav?T.teal:T.faint}}>
                      {sav!=null?sav.toLocaleString("nb-NO",{maximumFractionDigits:1}):"—"}
                    </td>
                    <td style={{padding:"2px 5px",fontSize:12,borderBottom:"1px solid "+T.rowBd}}>
                      {editable?<select value={l.savingType} onChange={e=>onSetLine(si,l.id,"savingType",e.target.value)}
                        style={{fontSize:10,padding:"2px 5px",borderRadius:3,cursor:"pointer",width:"100%",fontWeight:500,
                          border:"1px solid "+(l.savingType==="actual"?T.tealBd:T.blueBd),
                          background:l.savingType==="actual"?T.tealBg:T.blueBg,
                          color:l.savingType==="actual"?T.teal:T.blue}}>
                        <option value="identified">Identified</option>
                        <option value="actual">Actual</option>
                      </select>:<span style={{fontSize:10,padding:"2px 6px",borderRadius:3,fontWeight:500,
                        background:l.savingType==="actual"?T.tealBg:T.blueBg,
                        color:l.savingType==="actual"?T.teal:T.blue}}>{l.savingType}</span>}
                    </td>
                    <td style={{padding:"3px 5px",fontSize:12,borderBottom:"1px solid "+T.rowBd}}>
                      {editable?<input value={l.ref} onChange={e=>onSetLine(si,l.id,"ref",e.target.value)}
                        placeholder="Source" style={{width:"100%",minWidth:80,padding:"2px 5px",fontSize:10,
                          border:"1px solid "+T.border,borderRadius:3,background:"transparent",color:T.muted}}/>
                        :<span style={{fontSize:10,color:T.faint}}>{l.ref||"—"}</span>}
                    </td>
                  </tr>
                );
              }),
              ...crows.map(cr=>{
                const crid=cr.id||cr.uid;  // rows are created with id; uid only on legacy data
                const cqty=parseFloat(cr.reduction||cr.qty)||0,ccf=parseFloat(cr.cf)||0,csav=cqty&&ccf?cqty*ccf:null;
                const sc2c=SCOPE_COLORS[cr.scope]||{bg:T.slateBg,c:T.slate,bd:T.slateBd};
                return(
                  <tr key={crid} style={{borderBottom:"1px solid "+T.rowBd,background:T.amberBg}}>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd}}>
                      {editable?<input value={cr.type} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"type",e.target.value)}
                        placeholder="Custom type" style={{width:"100%",padding:"2px 5px",fontSize:11,
                          border:"1px solid "+T.amberBd,borderRadius:3,background:T.amberBg,color:T.amber}}/>
                        :<span style={{fontSize:11,color:T.amber}}>{cr.type||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input value={cr.unit} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"unit",e.target.value)}
                        placeholder="kg" style={{width:40,textAlign:"right",padding:"2px 4px",fontSize:10,
                          border:"1px solid "+T.border,borderRadius:3,background:T.surface,color:T.muted}}/>
                        :<span style={{fontFamily:T.mono,fontSize:10,color:T.faint}}>{cr.unit||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input type="number" min={0} value={cr.baseline||""} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"baseline",e.target.value)}
                        placeholder="—" style={{width:70,textAlign:"right",padding:"3px 6px",fontFamily:T.mono,fontSize:11,
                          border:"1px solid "+T.border,borderRadius:4,background:T.surface,color:T.muted}}/>
                        :<span style={{fontFamily:T.mono,fontSize:11,color:T.muted}}>{cr.baseline||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input type="number" min={0} value={cr.reduction||cr.qty||""} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"reduction",e.target.value)}
                        placeholder="0" style={{width:80,textAlign:"right",padding:"3px 7px",fontFamily:T.mono,fontSize:12,
                          border:"1px solid "+(cqty>0?sc2c.bd:T.border),borderRadius:4,
                          background:cqty>0?sc2c.bg:T.surface,color:cqty>0?sc2c.c:T.text}}/>
                        :<span style={{fontFamily:T.mono,fontSize:12,color:cqty>0?sc2c.c:T.faint}}>{cr.reduction||cr.qty||"—"}</span>}
                    </td>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd,textAlign:"right"}}>
                      {editable?<input type="number" min={0} value={cr.cf} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"cf",e.target.value)}
                        placeholder="CF" style={{width:52,textAlign:"right",padding:"3px 5px",fontFamily:T.mono,fontSize:11,
                          border:"1px solid "+T.amberBd,borderRadius:4,background:T.amberBg,color:T.amber}}/>
                        :<span style={{fontFamily:T.mono,fontSize:11,color:T.amber}}>{cr.cf||"—"}</span>}
                    </td>
                    <td style={{padding:"5px 7px",borderBottom:"1px solid "+T.rowBd,textAlign:"right",fontFamily:T.mono,fontWeight:csav?700:400,color:csav?T.teal:T.faint}}>
                      {csav!=null?csav.toLocaleString("nb-NO",{maximumFractionDigits:1}):"—"}
                    </td>
                    <td style={{padding:"2px 5px",borderBottom:"1px solid "+T.rowBd}}>
                      {editable?<select value={cr.savingType||"identified"} onChange={e=>onSetCustomRow(si,cr.id||cr.uid,"savingType",e.target.value)}
                        style={{fontSize:10,padding:"2px 5px",borderRadius:3,cursor:"pointer",width:"100%",fontWeight:500,
                          border:"1px solid "+((cr.savingType||"identified")==="actual"?T.tealBd:T.blueBd),
                          background:(cr.savingType||"identified")==="actual"?T.tealBg:T.blueBg,
                          color:(cr.savingType||"identified")==="actual"?T.teal:T.blue}}>
                        <option value="identified">Identified</option>
                        <option value="actual">Actual</option>
                      </select>:<span style={{fontSize:10,color:(cr.savingType||"identified")==="actual"?T.teal:T.blue}}>{cr.savingType||"identified"}</span>}
                    </td>
                    <td style={{padding:"3px 5px",borderBottom:"1px solid "+T.rowBd}}>
                      {editable?<div style={{display:"flex",gap:3,alignItems:"center"}}>
                        <input value={cr.ref||""} onChange={e=>onSetCustomRow(si,crid,"ref",e.target.value)}
                          placeholder="Source" style={{flex:1,minWidth:60,padding:"2px 5px",fontSize:10,
                            border:"1px solid "+T.border,borderRadius:3,background:"transparent",color:T.muted}}/>
                        {removeBtn(crid,()=>onDelCustomRow(si,crid))}
                      </div>:<span style={{fontSize:10,color:T.faint}}>{cr.ref||"—"}</span>}
                    </td>
                  </tr>
                );
              }),
            ];
          })}
        </tbody>
        <tfoot>
          {t.actual>0&&<tr style={{background:T.tealBg,borderTop:"2px solid "+T.tealBd}}>
            <td colSpan={6} style={{padding:"7px 9px",fontWeight:600,fontSize:12,color:T.teal}}>Actual saving</td>
            <td style={{padding:"7px 9px",textAlign:"right",fontFamily:T.mono,fontSize:13,fontWeight:700,color:T.teal}}>{fmt(t.actual)}</td>
            <td colSpan={2} style={{padding:"7px 9px",fontSize:10,color:T.muted}}>{t.actual>=1000?"= "+t.actual.toLocaleString("nb-NO",{maximumFractionDigits:0})+" kg":""}</td>
          </tr>}
          {t.identified>0&&<tr style={{background:T.blueBg,borderTop:t.actual>0?"none":"2px solid "+T.blueBd}}>
            <td colSpan={6} style={{padding:"7px 9px",fontWeight:600,fontSize:12,color:T.blue}}>Identified saving</td>
            <td style={{padding:"7px 9px",textAlign:"right",fontFamily:T.mono,fontSize:13,fontWeight:700,color:T.blue}}>{fmt(t.identified)}</td>
            <td colSpan={2} style={{padding:"7px 9px",fontSize:10,color:T.muted}}>{t.identified>=1000?"= "+t.identified.toLocaleString("nb-NO",{maximumFractionDigits:0})+" kg":""}</td>
          </tr>}
        </tfoot>
      </table>
    </div>
  );
}

// Guide words of one or more template categories as a plain list: the hover popup in Screening
// (plain, no box of its own) and the panel beside the description in the opportunity form.
function OppGuideWords({ cats, maxHeight, plain }) {
  if (!cats.length) return (
    <p style={{ margin:0, fontSize:12, color:T.muted, lineHeight:1.5 }}>
      No guide words are linked to this opportunity type. All of them are listed under Screening → Opportunities → Disciplines &amp; phases.
    </p>
  );
  return (
    <div style={plain ? undefined : { maxHeight, overflowY:maxHeight?"auto":undefined, border:"1px solid "+T.border,
                  borderRadius:6, background:T.surface2, padding:"8px 10px" }}>
      {cats.map(c => (
        <div key={c.id} style={{ marginBottom:cats.length>1?8:0 }}>
          {cats.length > 1 && <p style={{ margin:"0 0 3px", fontSize:11, fontWeight:600, color:T.text }}>{c.category}</p>}
          <ul style={{ margin:0, paddingLeft:16 }}>
            {c.words.map((wd, i) => (
              <li key={i} style={{ fontSize:12, color:T.text, lineHeight:1.5, marginBottom:2 }}>
                {wd.t}
                {wd.eg && (
                  <ul style={{ margin:"1px 0 0", paddingLeft:14 }}>
                    {wd.eg.map((e, j) => <li key={j} style={{ fontSize:11, color:T.muted, lineHeight:1.45 }}>{e}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ── Shared OppFormBody — used identically from OppForm and ScreeningTab ───────
function OppFormBody({ f, setF, onSave, onCancel, saveLabel, isScreening }) {
  const set = (k,v) => setF(p=>({...p,[k]:v}));
  const [activeSnapIdx, setActiveSnapIdx] = useState(
    () => Math.max(0,(f.ghgPhases||[]).length-1)
  );
  const [armedClear, armClear] = useArmedConfirm();   // the phase (its index) whose "Remove added rows" is armed

  const score = calcOppScore(f);
  const q = oppQuadrant(f);
  const prioLabel = q.label;
  const sc = { bg:q.bg, c:q.c };
  const scope = oppScopeOf(f);
  const typeValue = oppTypeValue(f.type);

  // Keep activeSnapIdx in bounds
  const snaps = f.ghgPhases||[];
  const safeIdx = Math.min(activeSnapIdx, snaps.length-1);
  const activeSnap = snaps[safeIdx]||null;
  // Only the latest (last) phase is editable and deletable.
  // Deleting the latest makes the previous one the new latest.
  const isLatest = (si) => si === snaps.length-1;
  const isActive = isLatest; // alias — only latest is editable

  // Snapshot updater targeting a specific index
  const updateSnap = (si, updater) => setF(p=>{
    const s=[...(p.ghgPhases||[])];
    s[si]=updater(s[si]); return {...p,ghgPhases:s};
  });
  const setSnapField = (si,k,v) => updateSnap(si,s=>({...s,[k]:v}));
  // A phase saved by an earlier version may hold only the rows that had numbers, so a row of the full
  // table is put into the phase before a value is typed into it or it is added
  const withLine = (lines, id) => {
    const g = GHG_LINES.find(x=>x.id===id);
    return !g || lines.some(l=>l.id===id&&!l.custom) ? lines : [...lines, ghgLineRow(g)];
  };
  const setLine      = (si,id,k,v) => updateSnap(si,s=>({...s,lines:withLine(s.lines||[],id).map(l=>l.id===id&&!l.custom?{...l,[k]:v}:l)}));
  // Rows added from the full table (one, or all the rest) show beside the type's own rows; taking
  // one out clears its numbers
  const addLines     = (si,ids) => updateSnap(si,s=>({...s,lines:ids.reduce((ls,id)=>withLine(ls,id),s.lines||[])
                                                      .map(l=>ids.includes(l.id)&&!l.custom?{...l,added:true}:l)}));
  const removeLines  = (si,ids) => updateSnap(si,s=>({...s,lines:(s.lines||[]).map(l=>{
    if (!ids.includes(l.id)||l.custom) return l;
    const g = GHG_LINES.find(x=>x.id===l.id), row = { ...l, ...(g ? ghgLineRow(g) : {}) };
    delete row.added; delete row.qty;   // qty: the reduction's name in older saves
    return row;
  })}));
  const removeLine   = (si,id) => removeLines(si,[id]);
  const delCustomRow = (si,id) => updateSnap(si,s=>({...s,lines:(s.lines||[]).filter(l=>l.id!==id)}));
  const setCustomRow = (si,id,k,v) => updateSnap(si,s=>({...s,lines:(s.lines||[]).map(l=>l.id===id?{...l,[k]:v}:l)}));

  const addPhaseSnapshot = () => {
    const prev = snaps[snaps.length-1]||null;
    const n = snaps.length+1;
    setF(p=>({...p,ghgPhases:[...p.ghgPhases,emptyGhgPhase("Phase "+n,prev)]}));
    setActiveSnapIdx(n-1); // jump to new latest
  };
  const deleteLatestPhase = () => {
    if (snaps.length === 0) return;
    const phase = snaps[snaps.length-1];
    if (!window.confirm("Delete phase \"" + (phase?.label||"this phase") + "\"? This cannot be undone.")) return;
    setF(p=>({...p,ghgPhases:p.ghgPhases.slice(0,-1)}));
    setActiveSnapIdx(Math.max(0, snaps.length-2));
  };

  const hasQuantitative = snaps.length > 0;

  const snapTotal = snapKg; // delegate to module-level snapKg
  const fmt = v => v>=1000?(v/1000).toLocaleString("nb-NO",{maximumFractionDigits:2})+" t CO₂e":v.toLocaleString("nb-NO",{maximumFractionDigits:1})+" kg CO₂e";

  const SCOPE_COLORS = {
    "Scope 1":{bg:T.redBg,c:T.red,bd:T.redBd},
    "Scope 2":{bg:T.blueBg,c:T.blue,bd:T.blueBd},
    "Scope 3 Cat 1":{bg:T.tealBg,c:T.teal,bd:T.tealBd},
    "Scope 3 Cat 4":{bg:T.purpleBg,c:T.purple,bd:T.purpleBd},
  };
  const thS={padding:"5px 8px",textAlign:"left",fontSize:TYPE.data,fontWeight:600,color:T.muted,
             borderBottom:"1px solid "+T.border,letterSpacing:"0.07em",textTransform:"uppercase",whiteSpace:"nowrap"};
  const tdS=(ex)=>({padding:"5px 7px",fontSize:12,borderBottom:"1px solid "+T.rowBd,...(ex||{})});

  // GhgSnapTable is a top-level component to prevent remounting on keystroke
  // All callbacks passed as props to maintain stable identity


  // SnapDiff: only show actual change; identified is never shown as negative
  // If actual increased, show +; if actual is new (was 0), show as first value
  // Biggest identified across all phases is the canonical figure — never show minus
  const SnapDiff = ({prev,curr}) => {
    const pT=snapKg(prev),cT=snapKg(curr);
    const dI=cT.identified-pT.identified;
    const dA=cT.actual-pT.actual;
    if(dI===0&&dA===0) return <span style={{fontSize:11,color:T.muted}}>Values carried forward.</span>;
    const fmtD = v => {
      const kg=Math.abs(v); const sign=v>=0?"+":"−";
      return sign+(kg>=1000?(kg/1000).toLocaleString("nb-NO",{maximumFractionDigits:1})+" t CO₂e":Math.round(kg)+" kg CO₂e");
    };
    return(<span style={{fontSize:11,display:"flex",gap:10,flexWrap:"wrap"}}>
      {dI!==0&&<span style={{color:dI>0?T.teal:T.amber,fontWeight:500}}>Identified {fmtD(dI)}</span>}
      {dA!==0&&<span style={{color:dA>0?T.teal:T.amber,fontWeight:500}}>Actual {fmtD(dA)}</span>}
    </span>);
  };

  return (
    <div>
      {/* ── Description ── */}
      <Card style={{marginBottom:"1rem"}}>
        <div style={{display:"grid",gridTemplateColumns:formCols(2, 260),gap:"10px 14px"}}>
          {/* The opportunity's scope, named and coloured as its Screening header */}
          <Fld label="Category" wide><CategoryBox label={scope && scope.title} color={scope && scope.color}/></Fld>
          <Fld label="Opportunity type">
            {f.prefillGhgIds&&f.prefillGhgIds.length>0 ? (
              <div style={{padding:"6px 10px",borderRadius:5,background:T.surface2,
                           border:"1px solid "+T.border,fontSize:12,color:T.text,fontWeight:500}}>
                {f.type||"—"}
              </div>
            ) : (
              <select value={typeValue} onChange={e=>set("type",e.target.value)} style={iw}>
                <option value="">Select type</option>
                {typeValue && !OPP_TYPE_OPTIONS.some(([v]) => v === typeValue) && <option value={typeValue}>{typeValue}</option>}
                {OPP_TYPE_GROUPS.map(g=>(
                  <optgroup key={g.label} label={g.label}>
                    {g.options.map(([v, l])=><option key={v} value={v}>{l}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </Fld>
          <Fld label="Materiality (CSRD)">
            <PillSwitch label="Materiality (CSRD)" options={MATERIALITY_PILLS} value={f.materiality} showSaved
              onChange={v=>set("materiality",v)}/>
          </Fld>
          <Fld label="Phase" wide><PhaseChips value={f.phase} onChange={v=>set("phase",v)}/></Fld>
          {/* Description and the template's guide words side by side: the guide words prompt, the user writes */}
          <Fld label="Opportunity description (required)">
            <textarea value={f.description} onChange={e=>set("description",e.target.value)} rows={8} aria-required="true"
              placeholder="Describe the opportunity for this project: what would change, and where"
              style={{...iw,resize:"vertical"}}/>
          </Fld>
          <Fld label="Guide words"><OppGuideWords cats={oppGuideFor(f)} maxHeight={190}/></Fld>
        </div>
      </Card>

      {/* ── NOx warning — shown when type is NOx ── */}
      {(f.type||"").includes("NOₓ") && (
        <div style={{marginBottom:"1rem",background:T.amberBg,border:"1px solid "+T.amberBd,borderRadius:8,padding:"12px 16px"}}>
          <p style={{margin:"0 0 8px",fontSize:12,fontWeight:700,color:T.amber,display:"flex",alignItems:"center",gap:8}}>
            <span>⚠</span> NOₓ is a regulated air pollutant — handle separately from GHG accounting
          </p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"6px 16px"}}>
            <div>
              <p style={{margin:"0 0 3px",fontSize:11,fontWeight:600,color:T.text}}>NOₓ tax (Norway)</p>
              <p style={{margin:0,fontSize:11,color:T.muted,lineHeight:1.55}}>
                NOₓ emissions are subject to the Norwegian NOₓ tax (NOₓ-avgift) under the NOₓ Fund agreement.
                Reductions represent a direct cost saving and should be quantified separately from CO₂e reductions.
              </p>
            </div>
            <div>
              <p style={{margin:"0 0 3px",fontSize:11,fontWeight:600,color:T.text}}>CO₂e conversion</p>
              <p style={{margin:0,fontSize:11,color:T.muted,lineHeight:1.55}}>
                A CO₂e factor (typically 296 kg CO₂e / kg NOₓ via GWP) can be applied for internal GHG accounting,
                but NOₓ reductions must not be aggregated with Scope 1 CO₂e in external or regulatory disclosure
                without an explicit methodology note.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Priority scoring — 3 dimensions ── */}
      <Card style={{marginBottom:"1rem",background:T.tealBg}} accent={T.teal}>
        <SectionLabel>Priority score = env value × business value × technical feasibility (max 125)</SectionLabel>
        <div style={{display:"grid",gridTemplateColumns:formCols(3, 150),gap:"12px 14px"}}>
          {[{k:"envValue",l:"Environmental value (1–5)",bk:"envBenefit",bl:"Environmental benefit"},
            {k:"bizValue",l:"Business value (1–5)",bk:"bizBenefit",bl:"Business / strategic benefit"},
            {k:"feasibility",l:"Technical feasibility (1–5)",bk:"techBenefit",bl:"Technical feasibility notes"}
          ].map(({k,l,bk,bl})=>(
            <div key={k}>
              <Fld label={l}>
                <select value={f[k]||0} onChange={e=>set(k,+e.target.value)} style={iw}>
                  <option value={0}>—</option>
                  {({
                    envValue:   [{v:1,l:"1 — Negligible"},{v:2,l:"2 — Minor"},{v:3,l:"3 — Moderate"},{v:4,l:"4 — Significant"},{v:5,l:"5 — Major"}],
                    bizValue:   [1,2,3,4,5].map(v=>({v,l:v+" — "+BIZ_VALUE_LABELS[v]})),
                    feasibility:[{v:1,l:"1 — Very difficult"},{v:2,l:"2 — Difficult"},{v:3,l:"3 — Moderate"},{v:4,l:"4 — Achievable"},{v:5,l:"5 — Easy"}],
                  }[k]||[]).map(o=>(
                    <option key={o.v} value={o.v}>{o.l}</option>
                  ))}
                </select>
              </Fld>
              <div style={{marginTop:6}}>
                <p style={{margin:"0 0 3px",fontSize:10,fontWeight:600,color:T.muted,
                           letterSpacing:"0.07em",textTransform:"uppercase"}}>{bl}</p>
                <textarea value={f[bk]||""} onChange={e=>set(bk,e.target.value)} rows={2}
                  style={{...iw,resize:"vertical",fontSize:12}}/>
              </div>
            </div>
          ))}
        </div>
        <div style={{marginTop:12,paddingTop:10,borderTop:"1px solid "+T.tealBd,
                     display:"flex",alignItems:"center",gap:12}}>
          <span style={{fontFamily:T.mono,fontSize:11,color:T.muted}}>Score:</span>
          <span style={{fontFamily:T.mono,fontSize:20,fontWeight:500,padding:"2px 12px",
                        borderRadius:5,background:sc.bg,color:sc.c}}>{score > 0 ? score : "N/A"}</span>
          <span style={{fontSize:12,fontWeight:600,color:sc.c}}>{prioLabel}</span>
        </div>
      </Card>

      {/* ── Savings estimate — quantitative only ── */}
      <Card style={{marginBottom:"1rem"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"1rem"}}>
          <SectionLabel style={{margin:0}}>Savings estimate</SectionLabel>
          {!hasQuantitative && (
            <button onClick={()=>{ setF(p=>({...p,ghgPhases:[emptyGhgPhase("Phase 1",null)]})); setActiveSnapIdx(0); }}
              style={{padding:"5px 14px",fontSize:11,fontWeight:500,cursor:"pointer",
                     fontFamily:T.sans,borderRadius:6,background:"transparent",color:T.teal,
                     border:"1px solid "+T.tealBd}}>
              + Add saving estimate
            </button>
          )}
        </div>
        {!hasQuantitative && (
          <p style={{fontSize:11,color:T.muted,margin:0}}>
            No estimate yet. Savings are entered as quantities (kg, kWh) and converted to CO₂e.
          </p>
        )}

        {/* Qualitative notes written before the estimate became quantitative-only: shown, never edited */}
        {(f.qualPhases||[]).length > 0 && (
          <div style={{marginTop:hasQuantitative?0:"0.75rem",marginBottom:hasQuantitative?"1rem":0,
                       border:"1px solid "+T.border,borderRadius:7,overflow:"hidden"}}>
            <div style={{padding:"6px 12px",background:T.surface2,fontSize:11,color:T.muted}}>
              Qualitative notes saved earlier — kept for reference, no longer editable
            </div>
            {(f.qualPhases||[]).map(qp=>(
              <div key={qp.id} style={{padding:"8px 12px",borderTop:"1px solid "+T.rowBd}}>
                <div style={{display:"flex",gap:8,alignItems:"baseline",marginBottom:2}}>
                  <span style={{fontSize:12,fontWeight:600,color:T.text}}>{qp.label}</span>
                  {qp.date && (
                    <span style={{fontFamily:T.mono,fontSize:10,color:T.muted}}>
                      {new Date(qp.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}
                    </span>
                  )}
                </div>
                <p style={{margin:0,fontSize:12,color:T.text,lineHeight:1.6}}>
                  {qp.note||<span style={{color:T.muted,fontStyle:"italic"}}>No note recorded</span>}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Quantitative — phase tabs + table */}
        {hasQuantitative && snaps.length > 0 && (
          <div>
            {/* Phase pill tabs */}
            <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:"0.75rem",flexWrap:"wrap"}}>
              {snaps.map((snap,si)=>{
                const t=snapTotal(snap);
                const hasData=t.identified>0||t.actual>0;
                const active=si===safeIdx;
                const latest=isLatest(si);
                return(
                  <div key={snap.id} style={{display:"flex",alignItems:"center",gap:0,
                    borderRadius:20,border:"1px solid "+(active?T.teal:T.border),
                    overflow:"hidden",background:active?T.teal:"transparent"}}>
                    <button onClick={()=>setActiveSnapIdx(si)}
                      style={{padding:"4px 10px",fontSize:11,fontWeight:500,cursor:"pointer",
                             fontFamily:T.sans,background:"transparent",border:"none",
                             color:active?"#fff":T.muted}}>
                      {snap.label}
                      {hasData&&<span style={{marginLeft:5,fontSize:10,opacity:0.75}}>
                        {t.identified>0?fmt(t.identified):fmt(t.actual)}
                      </span>}
                    </button>
                    {latest&&(
                      <button className="hit" onClick={deleteLatestPhase}
                        title="Delete this phase"
                        style={{padding:"4px 7px 4px 3px",fontSize:11,cursor:"pointer",
                               fontFamily:T.sans,background:"transparent",border:"none",
                               color:active?"rgba(255,255,255,0.7)":T.faint,lineHeight:1}}
                        onMouseEnter={e=>e.currentTarget.style.color=active?"#fff":T.red}
                        onMouseLeave={e=>e.currentTarget.style.color=active?"rgba(255,255,255,0.7)":T.faint}>
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
              <button onClick={addPhaseSnapshot}
                style={{padding:"4px 10px",borderRadius:20,fontSize:11,cursor:"pointer",
                       fontFamily:T.sans,background:"transparent",color:T.teal,
                       border:"1px solid "+T.tealBd}}>
                + Add phase
              </button>
            </div>
            {/* Show diff if not first phase */}
            {safeIdx > 0 && activeSnap && (
              <div style={{padding:"5px 10px",borderRadius:5,background:T.slateBg,
                           border:"1px solid "+T.border,marginBottom:"0.5rem",fontSize:11}}>
                <span style={{color:T.muted,marginRight:6}}>vs {snaps[safeIdx-1].label}:</span>
                <SnapDiff prev={snaps[safeIdx-1]} curr={activeSnap}/>
              </div>
            )}
            {/* Table header: snapshot label + date, editable if active */}
            {activeSnap && (
              <div style={{marginBottom:4,display:"flex",alignItems:"center",gap:10}}>
                {isLatest(safeIdx)
                  ? <input value={activeSnap.label} onChange={e=>setSnapField(safeIdx,"label",e.target.value)}
                      style={{padding:"3px 8px",fontSize:13,fontWeight:700,color:T.teal,
                        border:"1px solid "+T.tealBd,borderRadius:5,background:"transparent"}}/>
                  : <span style={{fontSize:13,fontWeight:600,color:T.muted}}>{activeSnap.label}</span>}
                <span style={{fontFamily:T.mono,fontSize:10,color:T.muted}}>
                  {new Date(activeSnap.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}
                </span>
                {!isActive(safeIdx)&&<span style={{fontSize:10,color:T.muted,fontStyle:"italic"}}>read-only</span>}
              </div>
            )}
            {activeSnap && (() => {
              // The rows of the opportunity's type, plus any added from the full table, in the table's order
              const prefillIds=f.prefillGhgIds||[];
              const relevant=relevantLines(f.type,prefillIds);
              const stdLines=(activeSnap.lines||[]).filter(l=>!l.custom);
              const addedIds=new Set(stdLines.filter(l=>l.added).map(l=>l.id));
              const visibleLines=GHG_LINES.filter(l=>relevant.includes(l)||addedIds.has(l.id));
              const otherLines=GHG_LINES.filter(l=>!visibleLines.includes(l));
              // Rows that can be taken out: added from the full table and not among the type's own rows
              const removable=GHG_LINES.filter(l=>addedIds.has(l.id)&&!relevant.includes(l)).map(l=>l.id);
              const visibleScopes=[...new Set(visibleLines.map(l=>l.scope))];
              const mergedLines=visibleLines.map(l=>{
                const s=stdLines.find(x=>x.id===l.id);
                return{...l,
                  reduction:s?s.reduction||s.qty||"":"",
                  baseline:s?s.baseline||"":"",
                  cf:(s&&s.cf!=="")?s.cf:l.cfDefault,
                  ref:s?s.ref||"":"",
                  savingType:s?s.savingType:"identified",
                  added:addedIds.has(l.id)&&!relevant.includes(l)};
              });
              const scopeGroups=visibleScopes.reduce((acc,sc)=>{acc[sc]=mergedLines.filter(l=>l.scope===sc);return acc;},{});
              const SCOPE_COLORS={"Scope 1":{bg:T.redBg,c:T.red,bd:T.redBd},"Scope 2":{bg:T.blueBg,c:T.blue,bd:T.blueBd},"Scope 3 Cat 1":{bg:T.tealBg,c:T.teal,bd:T.tealBd},"Scope 3 Cat 4":{bg:T.purpleBg,c:T.purple,bd:T.purpleBd}};
              const thS2={padding:"5px 8px",textAlign:"left",fontSize:TYPE.data,fontWeight:600,color:T.muted,borderBottom:"1px solid "+T.border,letterSpacing:"0.07em",textTransform:"uppercase",whiteSpace:"nowrap"};
              const tdS2=(ex)=>({padding:"5px 7px",fontSize:12,borderBottom:"1px solid "+T.rowBd,...(ex||{})});
              return (<>
                <GhgSnapTable
                  snap={activeSnap} si={safeIdx} editable={isActive(safeIdx)}
                  visibleScopes={visibleScopes} mergedLines={mergedLines}
                  scopeGroups={scopeGroups}
                  customForScope={(activeSnap.lines||[]).filter(l=>l.custom && visibleScopes.some(sc=>l.scope===sc||!l.scope))}
                  SCOPE_COLORS={SCOPE_COLORS} thS={thS2} tdS={tdS2} fmt={fmt}
                  snapKgFn={snapKg}
                  onSetLine={setLine} onSetCustomRow={setCustomRow}
                  onRemoveLine={removeLine} onDelCustomRow={delCustomRow}/>
                {/* Any other row of the full table, listed by scope, or all of them at once, can be added to
                    the phase being edited, and every added row taken out again (× arms, "Sure?" removes,
                    clearing their numbers; the type's own rows stay). In a narrow window the buttons drop
                    below the list. */}
                {isActive(safeIdx) && (otherLines.length > 0 || removable.length > 0) && (
                  <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginTop:6}}>
                    {otherLines.length > 0 && (<>
                      <select aria-label="Add a row from the full table" value="" onChange={e=>{ if (e.target.value) addLines(safeIdx, [e.target.value]); }}
                        style={{flex:"1 1 200px",width:"auto",minWidth:0,padding:"4px 8px",fontSize:11,fontWeight:500,fontFamily:T.sans,cursor:"pointer",
                                borderRadius:5,border:"1px solid "+T.tealBd,background:"transparent",color:T.teal}}>
                        <option value="">+ Add row from the full table</option>
                        {[...new Set(otherLines.map(l=>l.scope))].map(sc=>(
                          <optgroup key={sc} label={sc}>
                            {otherLines.filter(l=>l.scope===sc).map(l=><option key={l.id} value={l.id}>{l.type}</option>)}
                          </optgroup>
                        ))}
                      </select>
                      <button type="button" onClick={()=>addLines(safeIdx, otherLines.map(l=>l.id))}
                        style={{flex:"0 0 auto",padding:"4px 10px",fontSize:11,fontWeight:500,fontFamily:T.sans,cursor:"pointer",whiteSpace:"nowrap",
                                borderRadius:5,border:"1px solid "+T.tealBd,background:"transparent",color:T.teal}}>
                        + Add full table
                      </button>
                    </>)}
                    {removable.length > 0 && (
                      <button type="button" onClick={()=>{ if (armedClear===safeIdx) { armClear(null); removeLines(safeIdx, removable); } else armClear(safeIdx); }}
                        style={{flex:"0 0 auto",padding:"4px 10px",fontSize:11,fontWeight:armedClear===safeIdx?600:500,fontFamily:T.sans,cursor:"pointer",
                                whiteSpace:"nowrap",borderRadius:5,border:"1px solid "+T.redBd,background:"transparent",color:T.red}}>
                        {armedClear===safeIdx ? "Sure? Remove "+removable.length+(removable.length===1?" row":" rows") : "− Remove added rows"}
                      </button>
                    )}
                  </div>
                )}
              </>);
            })()}
            <p style={{fontSize:11,color:T.muted,margin:"0.5rem 0 0"}}>
              Fixed CFs: CO₂=1, NOₓ=296, CH₄=28 · Energy=0.57 kg CO₂e/kWh · Steel=2, material=1.5 kg CO₂e/kg.
            </p>
          </div>
        )}
      </Card>

      {/* ── Actions ── */}
      <div style={SAVE_ROW}>
        <RequiredHint show={!(f.description||"").trim()}>A description is required</RequiredHint>
        <Btn onClick={onCancel}>Cancel</Btn>
        <Btn variant="primary" onClick={()=>onSave(f)} disabled={!(f.description||"").trim()}>
          {saveLabel||"Save"}
        </Btn>
      </div>
    </div>
  );
}

// ── Opp form ──────────────────────────────────────────────────────────────────
function OppForm({ opp, onSave, onCancel }) {
  const base = { ...emptyOpp(), ...opp };
  const migrated = migrateOpp(base);
  const [f, setF] = useState({
    ...base,
    ghgPhases:   migrated.ghgPhases,
    qualPhases:  migrated.qualPhases,
    // showQualitative / showQuantitative derived from phase arrays — not persisted
  });
  // Transient screening hint — not stored on opp record
  const [prefillGhgIds] = useState(base.prefillGhgIds||[]);
  return (
    <div style={{padding:"1.25rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:"1.5rem",
                   paddingBottom:"1rem",borderBottom:"1px solid "+T.border}}>
        <Btn onClick={onCancel} variant="ghost">Back</Btn>
        <h2 style={{margin:0,fontSize:16,fontWeight:600}}>{opp.id?"Edit opportunity":"New opportunity"}</h2>
        {opp.ref&&<span style={{fontFamily:T.mono,fontSize:11,color:T.purple,fontWeight:500}}>{opp.ref}</span>}
      </div>
      <OppFormBody f={f} setF={setF} onSave={onSave} onCancel={onCancel}
        saveLabel={opp.id?"Save changes":"Add opportunity"}/>
    </div>
  );
}

// ── Shared table ─────────────────────────────────────────────────────────────
const TH = ({ children }) => (
  <th style={{ padding:"8px 12px", textAlign:"left", fontFamily:"var(--mono)",
               fontWeight:500, fontSize:TYPE.data, color:"var(--muted)", borderBottom:"1px solid var(--border)",
               whiteSpace:"nowrap", letterSpacing:"0.07em", textTransform:"uppercase",
               background:"var(--surface2)" }}>
    {children}
  </th>
);

// ── Legal references register (Screening / Legal references sub-tab) ──────────
// Every citation ("law/regulation") is its own unit: its own name, its own link,
// edited independently of its siblings in the same item. Overrides layer on top
// of RISK_CATEGORIES' shipped legalRef (localStorage, global — not per-project,
// since the guide-word register itself is global). The shipped baseline is never
// mutated: an override keeps its own original name+link, so a revert is always
// possible and nothing is silently, permanently lost.
//
// Four barriers guard a write, two before and two after:
//   before — (1) clicking "Edit" arms a confirm ("Edit this reference?"); only a
//              second click actually opens the Name/Link fields.
//            (2) clicking "Save" arms a second, independent confirm
//              ("Confirm save?") before anything commits — the app's standard
//              arm-then-fire pattern, reused rather than reinvented.
//   after  — (3) the change is written to a global edit history (localStorage,
//              same shape as project.changelog entries) as an "Edited legal
//              reference" entry with before → after fields — global because the
//              reference data itself is global, not tied to any one project.
//            (4) the row shows "Edited <date> — revert to original" for as long
//              as the override exists, so a bad edit is always one click from undone.
//
// Notes are the opposite of the reference data: per-project (project.legalRefNotes),
// free-form, no barriers — scratch space for "why this does/doesn't apply here".
// project omitted (undefined) → the standalone, global, fully-editable page (Portfolio-level).
// project supplied → the embedded, per-project view: read-only reference data, notes only.
function LegalReferencesPanel({ search, notify = () => {}, project, onChange }) {
  const editable = !project;
  const OVERRIDE_KEY  = LEGALREF_OVERRIDE_KEY;
  const CHANGELOG_KEY = "env-legalref-changelog";
  const [overrides, setOverrides] = useState(readLegalOverrides);
  const [changelog, setChangelog] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CHANGELOG_KEY) || "[]"); } catch { return []; }
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selfSearch, setSelfSearch] = useState("");  // standalone page owns its own search; embedded reuses the caller's
  const [armedEdit, armEdit] = useArmedConfirm();  // "<itemId>#<idx>" armed to ENTER edit mode
  const [armedSave, armSave] = useArmedConfirm();  // "<itemId>#<idx>" armed to COMMIT
  const [editingKey, setEditingKey] = useState(null);
  const [draftName, setDraftName]   = useState("");
  const [draftUrl,  setDraftUrl]    = useState("");
  const [openNoteKey, setOpenNoteKey] = useState(null);

  const persist   = next => { setOverrides(next); localStorage.setItem(OVERRIDE_KEY, JSON.stringify(next)); };
  const logGlobal = (action, detail, fields) => {
    const entry = { id:Date.now().toString(), ts:new Date().toISOString(), action, detail, fields:fields||[] };
    const next = [...changelog, entry];
    setChangelog(next); localStorage.setItem(CHANGELOG_KEY, JSON.stringify(next));
  };
  const notes    = project?.legalRefNotes || {};
  const setNote  = (key, text) => project && onChange({ ...project, legalRefNotes: { ...notes, [key]: text } });

  // Effective {cite, url, qualifier, tag} for citation idx of item, folding in any override.
  const citationsFor = item => legalCitationsFor(item, overrides);

  const startEditClick = c => {
    if (armedEdit === c.key) {
      setEditingKey(c.key); setDraftName(c.name); setDraftUrl(c.url); armEdit(null);
    } else {
      armEdit(c.key);
    }
  };
  const cancelEdit = () => { setEditingKey(null); setDraftName(""); setDraftUrl(""); armSave(null); };
  const commitEdit = (item, c) => {
    const nextName = draftName.trim() || c.baselineName;
    const nextUrl  = draftUrl.trim()  || c.baselineUrl;
    const next = { ...overrides, [c.key]: {
      name: nextName, url: nextUrl, editedAt: new Date().toISOString(),
      originalName: c.override?.originalName ?? c.baselineName,
      originalUrl:  c.override?.originalUrl  ?? c.baselineUrl,
    }};
    persist(next);
    const fields = [];
    if (c.name !== nextName) fields.push({ k:"Name", from:c.name, to:nextName });
    if (c.url  !== nextUrl)  fields.push({ k:"Link", from:c.url,  to:nextUrl  });
    if (fields.length) logGlobal("Edited legal reference", item.id + " — " + item.sub, fields);
    setEditingKey(null); setDraftName(""); setDraftUrl(""); armSave(null);
    notify("Reference updated — " + item.id);
  };
  const revertCitation = (item, c) => {
    const next = { ...overrides }; delete next[c.key];
    persist(next);
    const fields = [{ k:"Name", from:c.name, to:c.baselineName }, { k:"Link", from:c.url, to:c.baselineUrl }].filter(f=>f.from!==f.to);
    if (fields.length) logGlobal("Edited legal reference", item.id + " — " + item.sub, fields);
    notify("Reverted to original reference — " + item.id);
  };

  const q  = ((search !== undefined ? search : selfSearch)||"").trim().toLowerCase();
  const th = { textAlign:"left", fontSize:TYPE.data, fontWeight:600, letterSpacing:"0.06em", textTransform:"uppercase",
               color:T.muted, padding:"0 10px 7px 0", borderBottom:"1px solid "+T.border };
  const btn = (armed, kind) => ({
    fontSize:11, fontWeight:600, padding:"3px 9px", borderRadius:5, cursor:"pointer", fontFamily:T.sans,
    border:"1px solid "+(armed?T.amberBd:kind==="save"?T.tealBd:T.border),
    background:armed?T.amberBg:kind==="save"?T.tealBg:"transparent",
    color:armed?T.amber:kind==="save"?T.teal:T.muted,
  });

  return (
    <div>
      {search === undefined && (
        <input value={selfSearch} onChange={e=>setSelfSearch(e.target.value)} placeholder="Search references..."
          style={{ width:240, padding:"6px 10px", fontSize:12, border:"1px solid "+T.border, borderRadius:6,
                   background:T.surface, color:T.text, marginBottom:16, display:"block" }}/>
      )}

      {editable && (
        <div {...clickable(()=>setHistoryOpen(o=>!o), "Edit history")} aria-expanded={historyOpen}
          style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 10px", marginBottom:16,
                   background:T.surface2, border:"1px solid "+T.border, borderRadius:6, cursor:"pointer" }}>
          <span style={{ fontSize:11.5, fontWeight:600, color:T.text }}>Edit history</span>
          <span style={{ fontSize:TYPE.data, color:T.muted }}>{changelog.length} change{changelog.length!==1?"s":""} · global, all projects</span>
          <span style={{ fontSize:11, color:T.faint, marginLeft:"auto" }}>{historyOpen?"▾":"▸"}</span>
        </div>
      )}
      {editable && historyOpen && (
        <div style={{ marginBottom:20, border:"1px solid "+T.border, borderRadius:6, overflow:"hidden" }}>
          {changelog.length===0 ? (
            <p style={{ margin:0, padding:"12px 14px", fontSize:12, color:T.muted }}>No edits yet.</p>
          ) : [...changelog].reverse().map((entry,i,arr) => {
            const ts = new Date(entry.ts);
            return (
              <div key={entry.id} style={{ display:"flex", gap:10, padding:"8px 14px",
                borderBottom:i<arr.length-1?"1px solid "+T.rowBd:"none" }}>
                <div style={{ width:6, height:6, borderRadius:"50%", background:T.amber, marginTop:5, flexShrink:0 }}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:"flex", gap:8, alignItems:"baseline", flexWrap:"wrap", marginBottom:2 }}>
                    <span style={{ fontSize:11, color:T.text, fontWeight:500 }}>{entry.detail}</span>
                    <span style={{ fontFamily:T.mono, fontSize:9.5, color:T.faint }}>
                      {ts.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})} {ts.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}
                    </span>
                  </div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
                    {(entry.fields||[]).map((f,fi)=>(
                      <span key={fi} style={{ fontSize:10.5, padding:"1px 7px", borderRadius:10, background:T.surface2,
                        border:"1px solid "+T.border, color:T.muted, display:"flex", alignItems:"center", gap:4 }}>
                        <span style={{ color:T.faint, fontSize:9.5 }}>{f.k}</span>
                        <span style={{ textDecoration:"line-through" }}>{f.from}</span>
                        <span style={{ color:T.faint }}>→</span>
                        <span style={{ color:T.text }}>{f.to}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {RISK_CATEGORIES.map(cat => {
        const col = COLOR_MAP[cat.color] || COLOR_MAP.gray;
        const items = cat.items.filter(it => {
          if (!q) return true;
          if (it.sub.toLowerCase().includes(q) || it.aspect.toLowerCase().includes(q) || it.id.includes(q)) return true;
          return citationsFor(it).some(c => c.name.toLowerCase().includes(q) || (c.url||"").toLowerCase().includes(q));
        });
        if (!items.length) return null;
        return (
          <div key={cat.cat} style={{ marginBottom:22 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 10px",
                          background:col.bg, borderLeft:"3px solid "+col.head, borderRadius:5, marginBottom:8 }}>
              <span style={{ fontSize:12.5, fontWeight:600, color:col.head }}>{cat.cat}</span>
              <span style={{ fontSize:TYPE.data, color:T.muted, marginLeft:"auto" }}>
                {items.length} item{items.length!==1?"s":""}
              </span>
            </div>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <colgroup><col style={{width:"22%"}}/><col style={{width:"30%"}}/><col/></colgroup>
              <thead><tr>
                <th style={th}>Item</th><th style={th}>Legal / regulatory reference</th><th style={th}>Title</th>
              </tr></thead>
              <tbody>
                {/* One row per CITATION, with the item cell spanning its citations, so the
                    Title column stays aligned with the reference it belongs to. */}
                {items.flatMap(item => {
                  const cits = citationsFor(item);
                  if (!cits.length) return [];
                  return cits.map((c, ci) => {
                    const lastOfItem = ci === cits.length - 1;
                    const cellBd = lastOfItem ? "1px solid "+T.border : "1px solid "+T.rowBd;
                    return (
                  <tr key={c.key}>
                    {ci === 0 && (
                      <td rowSpan={cits.length}
                        style={{ padding:"9px 10px 9px 0", verticalAlign:"top", borderBottom:"1px solid "+T.border }}>
                        <div style={{ fontSize:12.5, fontWeight:500, color:T.text }}>{item.sub}</div>
                        <div style={{ fontSize:TYPE.data, color:T.muted, marginTop:2, lineHeight:1.4 }}>{item.aspect}</div>
                      </td>
                    )}
                    <td style={{ padding:"9px 10px 9px 0", verticalAlign:"top", borderBottom:cellBd }}>
                      <div style={{ display:"flex", flexDirection:"column", gap:8, alignItems:"flex-start" }}>
                          <div style={{ width:"100%" }}>
                            {editingKey === c.key ? (
                              <div style={{ display:"flex", flexDirection:"column", gap:5, padding:"8px 10px",
                                            border:"1px solid "+T.tealBd, borderRadius:6, background:T.tealBg }}>
                                <label style={{ display:"flex", flexDirection:"column", gap:2 }}>
                                  <span style={{ fontSize:9.5, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.06em" }}>Name</span>
                                  <input value={draftName} onChange={e=>setDraftName(e.target.value)}
                                    style={{ fontSize:12.5, padding:"4px 7px", border:"1px solid "+T.border, borderRadius:4,
                                             background:T.surface, color:T.text, fontFamily:T.sans }}/>
                                </label>
                                <label style={{ display:"flex", flexDirection:"column", gap:2 }}>
                                  <span style={{ fontSize:9.5, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.06em" }}>Link</span>
                                  <input value={draftUrl} onChange={e=>setDraftUrl(e.target.value)}
                                    style={{ fontSize:11.5, padding:"4px 7px", border:"1px solid "+T.border, borderRadius:4,
                                             background:T.surface, color:T.text, fontFamily:T.mono }}/>
                                </label>
                                <div style={{ display:"flex", gap:6, marginTop:2 }}>
                                  <button onClick={()=> armedSave===c.key ? commitEdit(item,c) : armSave(c.key)}
                                    style={btn(armedSave===c.key, "save")}>
                                    {armedSave===c.key ? "Confirm save?" : "Save"}
                                  </button>
                                  <button onClick={cancelEdit} style={btn(false, "cancel")}>Cancel</button>
                                </div>
                              </div>
                            ) : (
                              <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
                                <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
                                  {c.url ? (
                                    <a href={c.url} target="_blank" rel="noopener noreferrer"
                                      title={c.url}
                                      style={{ fontFamily:T.mono, fontSize:11.5, color:T.teal, textDecoration:"none",
                                               borderBottom:"1px solid "+T.tealBd }}>
                                      {c.name}
                                    </a>
                                  ) : (
                                    <span style={{ fontFamily:T.mono, fontSize:11.5, color:T.muted }}>{c.name}</span>
                                  )}
                                  {c.qualifier && (
                                    <span style={{ fontSize:9.5, fontWeight:700, padding:"1px 6px", borderRadius:3,
                                      background:c.tag==="m"?T.redBg:c.tag==="bp"?T.tealBg:T.slateBg,
                                      color:c.tag==="m"?T.red:c.tag==="bp"?T.teal:T.slate }}>
                                      {c.qualifier}
                                    </span>
                                  )}
                                  {editable && (
                                    <button className="hit" onClick={()=>startEditClick(c)}
                                      aria-label={(armedEdit===c.key?"Confirm edit ":"Edit ")+c.name}
                                      style={{ ...btn(armedEdit===c.key, "edit"), padding:"2px 8px", fontSize:10 }}>
                                      {armedEdit===c.key ? "Confirm edit?" : "Edit"}
                                    </button>
                                  )}
                                  {project && (
                                    <button className="hit" onClick={()=>setOpenNoteKey(k=>k===c.key?null:c.key)}
                                      aria-label={(notes[c.key]?"Edit note for ":"Add note for ")+c.name}
                                      style={{ padding:"2px 8px", fontSize:10, fontWeight:600, borderRadius:5, cursor:"pointer",
                                               fontFamily:T.sans, border:"1px solid "+(notes[c.key]?T.purpleBd:T.border),
                                               background:notes[c.key]?T.purpleBg:"transparent",
                                               color:notes[c.key]?T.purple:T.muted }}>
                                      {notes[c.key] ? "Note ✓" : "+ Note"}
                                    </button>
                                  )}
                                  {editable && c.override && (
                                    <span style={{ fontSize:10, color:T.muted, fontStyle:"italic" }}>
                                      Edited {new Date(c.override.editedAt).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}
                                      {" — "}
                                      <button onClick={()=>revertCitation(item,c)}
                                        style={{ fontSize:10, color:T.teal, background:"none", border:"none", padding:0,
                                                 cursor:"pointer", textDecoration:"underline", fontFamily:"inherit" }}>
                                        revert to original
                                      </button>
                                    </span>
                                  )}
                                </div>
                                {project && openNoteKey === c.key && (
                                  <textarea value={notes[c.key]||""} onChange={e=>setNote(c.key, e.target.value)} rows={2}
                                    placeholder="Note for this project only — e.g. why this does or doesn't apply here"
                                    style={{ width:"100%", boxSizing:"border-box", fontSize:12, padding:"5px 8px",
                                             border:"1px solid "+T.purpleBd, borderRadius:5, background:T.surface, color:T.text,
                                             fontFamily:T.sans, resize:"vertical" }}/>
                                )}
                                {openNoteKey !== c.key && notes[c.key] && (
                                  <p style={{ margin:0, fontSize:11, color:T.purple, fontStyle:"italic", lineHeight:1.4 }}>
                                    {notes[c.key]}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                      </div>
                    </td>
                    <td style={{ padding:"9px 0 9px 0", verticalAlign:"top", borderBottom:cellBd }}>
                      {legalRefTitle(c.baselineName)
                        ? <span style={{ fontSize:11.5, color:T.text, lineHeight:1.5 }}>{legalRefTitle(c.baselineName)}</span>
                        : <span style={{ fontSize:11, color:T.faint }}>—</span>}
                    </td>
                  </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

// ── Screening tab ─────────────────────────────────────────────────────────────
// Where a popup anchored to `el` fits. The Screening list scrolls inside its own box, so the room
// around the mark is the window cut down by every scrolling (clipping) ancestor, not the window alone.
// Rectangles are in window pixels; the content pane can be zoomed, so offsets and sizes are turned
// back into the popup's own CSS pixels with the zoom of the nearest scrolling box.
// Returns { above, left (offset from the mark), width, maxHeight } in CSS pixels.
function popupPlacement(el, want = { width:380, height:300 }) {
  const r = el.getBoundingClientRect();
  let top = 0, left = 0, bottom = window.innerHeight, right = window.innerWidth, z = 0;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (!/auto|scroll|hidden|clip/.test(s.overflowY + " " + s.overflowX)) continue;
    const b = p.getBoundingClientRect();
    if (!b.width || !b.height) continue;                       // not laid out
    let bt = b.top, bl = b.left, bb = b.bottom, br = b.right;
    if (!z) {
      // the nearest scrolling box sets the zoom, and only its inside counts (no border, no scrollbar)
      z = p.offsetWidth ? b.width / p.offsetWidth : 1;
      if (!(z > 0.25 && z < 4)) z = 1;
      bt += (p.clientTop || 0) * z;  bl += (p.clientLeft || 0) * z;
      if (p.clientHeight) bb = Math.min(bb, bt + p.clientHeight * z);
      if (p.clientWidth)  br = Math.min(br, bl + p.clientWidth * z);
    }
    top = Math.max(top, bt); left = Math.max(left, bl); bottom = Math.min(bottom, bb); right = Math.min(right, br);
  }
  z = z || 1;
  const gap   = 8 * z;
  const below = bottom - r.bottom, above = r.top - top;
  const up    = below < want.height * z && above > below;
  const width = Math.max(160, Math.min(want.width, (right - left - 2 * gap) / z));
  const x     = Math.max(left + gap, Math.min(r.left - gap, right - gap - width * z));   // popup's left edge
  return { above:up, left:(x - r.left) / z, width, maxHeight:Math.max(80, ((up ? above : below) - 2 * gap) / z) };
}

// Guide words for one Screening opportunity button: a small "i" mark beside the row's label that
// shows the template's guide words while it is hovered or focused. Escape or a click elsewhere closes
// it; clicking the mark keeps it open (for touch screens). It opens above the row when there is more
// room there, and stays inside the visible part of the Screening list (scrolling if it is taller).
function GuideWordsHint({ btn, color }) {
  const [open, setOpen]     = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace]   = useState({ above:false, left:-8, width:380, maxHeight:420 });
  const tipId   = "gw-" + React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const wrapRef = React.useRef(null);
  const hovered = React.useRef(false);  // pointer over the mark or its popup
  const show = () => {
    if (wrapRef.current) setPlace(popupPlacement(wrapRef.current));
    setOpen(true);
  };
  const hide = () => { setOpen(false); setPinned(false); };
  useEffect(() => {
    if (!open) return;
    const onKey  = e => { if (e.key === "Escape") hide(); };
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) hide(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]);
  const label = btn.label.replace("\n"," ");
  return (
    <span ref={wrapRef} style={{ position:"relative", display:"inline-flex", flexShrink:0 }}
      onMouseEnter={() => { hovered.current = true; show(); }}
      onMouseLeave={() => { hovered.current = false; if (!pinned) setOpen(false); }}
      onFocus={show}
      // a click on the popup's own text moves focus away from the mark: keep it open while pointed at
      onBlur={e => { if (!pinned && !hovered.current && !e.currentTarget.contains(e.relatedTarget)) hide(); }}>
      <button type="button" className="hit" aria-label={"Guide words for "+label}
        aria-describedby={open ? tipId : undefined} aria-expanded={open}
        onClick={() => { if (pinned) hide(); else { show(); setPinned(true); } }}
        style={{ width:15, height:15, borderRadius:"50%", padding:0, cursor:"help", flexShrink:0,
                 border:"1px solid "+(open ? color.head : T.border), background:open ? color.bg : "transparent",
                 color:open ? color.head : T.muted, fontFamily:T.sans, fontSize:TYPE.data, fontWeight:700,
                 lineHeight:"13px", textAlign:"center" }}>
        i
      </button>
      {open && (
        <div id={tipId} role="tooltip"
          style={{ position:"absolute", zIndex:40, left:place.left, width:place.width, boxSizing:"border-box",
                   ...(place.above ? { bottom:"100%", paddingBottom:6 } : { top:"100%", paddingTop:6 }) }}>
          <div style={{ background:T.surface, border:"1px solid "+T.border, borderTop:"3px solid "+color.head,
                        borderRadius:8, boxShadow:"var(--shadow-menu)", padding:"10px 12px", cursor:"auto",
                        maxHeight:place.maxHeight, overflowY:"auto", boxSizing:"border-box" }}>
            <p style={{ margin:"0 0 6px", fontSize:11, fontWeight:600, color:color.head }}>Guide words · {label}</p>
            <OppGuideWords cats={oppGuideFor({ _screeningId:btn.id })} plain/>
          </div>
        </div>
      )}
    </span>
  );
}

// Register entries keyed by the guide word (_screeningId) they were made from, in register order.
const NO_ENTRIES = [];
function entriesByGuideWord(list, rowOf = id => id) {
  const m = new Map();
  for (const x of list) {
    if (!x._screeningId) continue;
    const row = rowOf(x._screeningId);
    if (!m.has(row)) m.set(row, []);
    m.get(row).push(x);
  }
  return m;
}

// Screening checklist rows addressed (an entry made from the row, or the row skipped), over both lists
function screeningProgress(project) {
  const skipped = project.screeningSkips || {};
  const asp = entriesByGuideWord(project.aspects || []);
  const opp = entriesByGuideWord(project.opportunities || project.opps || [], oppButtonId);
  const riskRows = RISK_CATEGORIES.flatMap(c => c.items.map(i => i.id));
  const oppRows  = [...OPP_SCOPE1_BUTTONS, ...OPP_SCOPE2_BUTTONS, ...OPP_SCOPE3_BUTTONS].map(b => b.id);
  const done = riskRows.filter(id => asp.has(id) || skipped[id]).length
             + oppRows.filter(id => opp.has(id) || skipped["opp_"+id]).length;
  return { done, total: riskRows.length + oppRows.length };
}

// ── The project workspace, in the order a screening is run ────────────────────
// Each step is one top-level tab, opened in one click; its id is the tab id.
// The tabs sit in two blocks, the screening and then the studies and results. A narrow window wraps a
// block as a whole, so Environmental Budget to Changes stay on one row together; a block wider than the
// window on its own (a narrow window with the sidebar open) wraps inside itself rather than run off-screen.
const PROJECT_STEPS = [
  { id:"info",          label:"Project info",         block:0 },
  { id:"screening",     label:"Screening",            block:0 },
  { id:"risks",         label:"Risks",                block:0 },
  { id:"opportunities", label:"Opportunities",        block:0 },
  { id:"footprint",     label:"Environmental Budget", block:1 },
  { id:"waste",         label:"Waste Handling",       block:1 },
  { id:"bat",           label:"BAT",                  block:1 },
  { id:"dashboard",     label:"Dashboard",            block:1 },
  { id:"changes",       label:"Changes",              block:1 },
];
const STEP_BLOCKS = [0, 1].map(b => PROJECT_STEPS.filter(s => s.block === b));

// `back` is Screening as the user left it to open a register entry from a checklist row (list, open
// categories, the row), so closing that entry comes back to the same place; it is used once.
function ScreeningTab({ project, onChange, onAddAspect, onAddOpp, notify, onJump = () => {}, back = null, onBackDone = () => {} }) {
  const [mode, setMode]               = useState(back ? back.mode : "risks");
  const [expanded, setExpanded]       = useState(back ? back.expanded : {});
  const [view, setView]               = useState("guide");
  const [riskForm, setRiskForm]       = useState(emptyAspect());
  const [riskNotes, setRiskNotes]     = useState({});   // legal-note edits made in the open risk form
  const [oppForm, setOppForm]         = useState(emptyOpp());
  const [legalSearch, setLegalSearch] = useState("");   // Legal references is the only searchable list
  const [oppView, setOppView]         = useState(back ? back.oppView : "checklist"); // Opportunities: "checklist" | "disciplines"
  const rootRef = React.useRef(null);
  // The guide-word row a checklist form came from: Save, Back to guide or Cancel brings that row back
  // into view, since the screening goes on from there. A form opens at its top, with the cursor in its
  // description, and so does a form started again with Clear (counted by starts, as the view stays "form").
  const [returnRow, setReturnRow] = useState(null);
  const [starts, setStarts] = useState(0);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (view === "form") {
      const box = root.closest("[data-scrollbox]");
      if (box) box.scrollTop = 0;
      const d = root.querySelector('textarea[placeholder^="Describe"]');
      if (d) d.focus({ preventScroll:true });
      return;
    }
    if (!returnRow) return;
    const row = [...root.querySelectorAll("[data-row]")].find(e => e.getAttribute("data-row") === returnRow);
    if (row && row.scrollIntoView) row.scrollIntoView({ block:"center" });
    setReturnRow(null);
  }, [view, returnRow, starts]);
  // Back from a register entry: bring the row it was opened from into view, with keyboard focus on
  // its link, once
  useEffect(() => {
    if (!back) return;
    const row = rootRef.current && [...rootRef.current.querySelectorAll("[data-row]")].find(e => e.getAttribute("data-row") === back.rowId);
    if (row && row.scrollIntoView) row.scrollIntoView({ block:"center" });
    const link = row && row.querySelector('[role="button"]');
    if (link) link.focus({ preventScroll:true });
    onBackDone();
  }, []);
  // Opening a register entry from a row leaves Screening; this says where to come back to
  const jump = (kind, id, rowId) => onJump(kind, id, { mode, expanded, oppView, rowId });
  // Skips are workshop decisions, not view state — persisted on the project record
  const skipped    = project.screeningSkips || {};
  const toggleSkip = id => onChange({ ...project,
    screeningSkips: { ...skipped, [id]: !skipped[id] } });
  // Register entries already made from a guide word, grouped once per change of the registers
  // rather than filtered per row. One guide word can hold several.
  const aspectsById = React.useMemo(() => entriesByGuideWord(project.aspects || []), [project.aspects]);
  const oppsById    = React.useMemo(() => entriesByGuideWord(project.opportunities || project.opps || [], oppButtonId),
                                    [project.opportunities, project.opps]);
  const aspectsOf   = id => aspectsById.get(id) || NO_ENTRIES;
  const oppsOf      = id => oppsById.get(id) || NO_ENTRIES;

  const isRisks = mode === "risks";
  const toggleCat = k => setExpanded(p => ({ ...p, [k]:p[k] === false }));   // open unless false, so one click closes
  const setRF = (k, v) => setRiskForm(p => ({ ...p, [k]:v }));
  const showToast = msg => notify(msg);   // route through the shared shell toast

  // A guide word opens the risk form with its aspect text; the description is the user's to write
  const startRisk = (item, color) => {
    setRiskForm({ ...emptyAspect(), aspect:item.aspect, area:item.sub, activity:item.hint||"",
                  _color:color, _screeningId:item.id });
    setRiskNotes({});
    setView("form");
    setStarts(n => n + 1);
  };
  // Back to the checklist, at the row the open form came from
  const toGuide = () => {
    const id = mode === "opps" ? oppForm._screeningId : riskForm._screeningId;
    setReturnRow(id ? (mode === "opps" ? oppButtonId(id) : id) : null);
    setView("guide");
  };
  const saveRisk  = () => {
    if (aspectIncomplete(riskForm)) return;
    onAddAspect(aspectForSave(riskForm), riskNotes);
    toGuide();
    setRiskForm(emptyAspect()); setRiskNotes({});
    showToast("Aspect saved to register");
  };

  // A scope button opens the opportunity form; the description starts empty
  const prefillOppScope = (type, ghgIds, color, btnId) => {
    const newOpp = {
      ...emptyOpp(),
      type, _color:color||"",
      ghgPhases: ghgIds&&ghgIds.length>0 ? [emptyGhgPhase("Phase 1", null)] : [],
    };
    newOpp.prefillGhgIds = ghgIds||[];
    newOpp._screeningId = btnId||null;  // use the button id directly — no mismatch
    setOppForm(newOpp);
    setView("form");
  };

  const saveOpp = () => {
    if (!(oppForm.description||"").trim()) return;
    onAddOpp(oppForm);
    toGuide();
    setOppForm(emptyOpp());
    showToast("Opportunity saved to register");
  };

  // Shared look of the two small controls on a registered row
  const refChip = (bg, c, bd) => ({ fontFamily:T.mono, fontSize:10, padding:"1px 6px", borderRadius:3,
    background:bg, color:c, border:"1px solid "+bd, flexShrink:0, cursor:"pointer" });
  const addMore = { fontSize:12, lineHeight:1, padding:"2px 7px", borderRadius:12, border:"1px solid "+T.border,
    background:"transparent", color:T.muted, cursor:"pointer", flexShrink:0, fontFamily:T.sans };

  return (
    <div ref={rootRef} style={{ margin:"-1.25rem", display:"flex", flexDirection:"column" }}>
      {/* ── Top bar: stays in view while the checklist or a form scrolls ── */}
      <div style={{ padding:"0.6rem 1rem 0.5rem", background:T.surface, borderBottom:"1px solid "+T.border,
                    display:"flex", alignItems:"center", gap:12, flexWrap:"wrap",
                    position:"sticky", top:0, zIndex:6 }}>
        <SubTabs tabs={[{id:"risks",label:"Risks"},{id:"opps",label:"Opportunities"},{id:"legal",label:"Legal references"}]}
          active={mode} onChange={m=>{ setMode(m); setView("guide"); setLegalSearch(""); }}/>
        {/* Risks and Opportunities are added from their guide words only: no search, no blank form */}
        {mode === "legal" && (
          <input value={legalSearch} onChange={e=>setLegalSearch(e.target.value)}
            placeholder="Search references..."
            style={{ width:200, padding:"5px 10px", fontSize:12, border:"1px solid "+T.border,
                     borderRadius:6, background:T.surface, color:T.text }}/>
        )}
        {view === "form" && (
          <button type="button" onClick={toGuide}
            style={{ marginLeft:"auto", padding:"5px 12px", fontSize:12, borderRadius:6,
                     border:"1px solid "+T.border, background:"transparent", color:T.muted, cursor:"pointer" }}>
            ← Back to guide
          </button>
        )}
      </div>

      {/* ── Content ── */}
      <div style={{ padding:"0.9rem 1rem" }}>

        {/* ══ LEGAL REFERENCES — register of every guide-word item's citation ══ */}
        {mode === "legal" && <LegalReferencesPanel search={legalSearch} notify={notify} project={project} onChange={onChange}/>}

        {/* ══ RISKS GUIDE — checklist layout ═══════════════════════════════════ */}
        {view === "guide" && isRisks && (() => {
          const totalAll = RISK_CATEGORIES.reduce((s,c)=>s+c.items.length,0);
          const skippedAll = RISK_CATEGORIES.reduce((s,c)=>s+c.items.filter(it=>skipped[it.id]).length,0);
          // addressed = an entry made from the row or the row skipped, counted once (as on the Screening tab)
          const doneAll = RISK_CATEGORIES.reduce((s,c)=>s+c.items.filter(it=>aspectsOf(it.id).length>0||skipped[it.id]).length,0);
          const pct = totalAll>0?Math.round(doneAll/totalAll*100):0;

          return (
            <div>
              {/* Overall progress */}
              <div style={{ marginBottom:"1rem" }}>
                <div style={{ height:4, background:T.border, borderRadius:2, overflow:"hidden", marginBottom:5 }}>
                  <div style={{ height:4, width:pct+"%", background:T.teal, borderRadius:2, transition:"width 0.3s" }}/>
                </div>
                <div style={{ display:"flex", justifyContent:"space-between" }}>
                  <span style={{ fontSize:11, color:T.muted }}>{doneAll} of {totalAll} risks addressed</span>
                  {skippedAll>0&&<span style={{ fontSize:11, color:T.muted }}>{skippedAll} skipped</span>}
                </div>
              </div>

              {RISK_CATEGORIES.map(cat=>{
                const col=COLOR_MAP[cat.color]||COLOR_MAP.gray;
                const key="risk_cat_"+cat.cat;
                const open=expanded[key]!==false;
                const addressed=cat.items.filter(it=>aspectsOf(it.id).length>0||skipped[it.id]).length;
                return(
                  <div key={cat.cat} style={{ marginBottom:6 }}>
                    {/* Category header */}
                    <div {...clickable(()=>toggleCat(key), cat.cat)} aria-expanded={open}
                      style={{ display:"flex", alignItems:"center", gap:10,
                               padding:"8px 14px", background:col.bg,
                               border:"1px solid "+col.border,
                               borderLeft:"3px solid "+col.head,
                               borderRadius:6, cursor:"pointer", userSelect:"none",
                               marginBottom:open?2:0 }}>
                      <span style={{ fontSize:13, fontWeight:600, color:col.head, flex:1 }}>{cat.cat}</span>
                      <span style={{ fontSize:11, padding:"2px 8px", borderRadius:10,
                                     background:addressed===cat.items.length?T.greenBg:addressed>0?T.tealBg:T.slateBg,
                                     color:addressed===cat.items.length?T.green:addressed>0?T.teal:T.faint,
                                     border:"1px solid "+(addressed===cat.items.length?T.greenBd:addressed>0?T.tealBd:T.border) }}>
                        {addressed}/{cat.items.length}
                      </span>
                      <span style={{ fontSize:11, color:T.faint }}>{open?"▾":"▸"}</span>
                    </div>

                    {/* Item list */}
                    {open&&(
                      <div style={{ borderLeft:"3px solid "+col.border, marginLeft:6, paddingLeft:4 }}>
                        {cat.items.map((item,i)=>{
                          const entries=aspectsOf(item.id);
                          const isAdded=entries.length>0;
                          const isSkipped=!!skipped[item.id];
                          return(
                            <div key={i} data-row={item.id} style={{ display:"flex", alignItems:"center", gap:8,
                                                   padding:"6px 10px", borderRadius:5,
                                                   borderBottom:"1px solid "+T.rowBd }}>
                              {/* Status / add: check-circle button (click to add); plain dot once resolved */}
                              {isAdded||isSkipped ? (
                                <div style={{ width:12, height:12, borderRadius:"50%", flexShrink:0,
                                               background:isAdded?T.green:T.border,
                                               border:"1.5px solid "+(isAdded?T.greenBd:T.muted) }}/>
                              ) : (
                                <button className="hit" onClick={()=>startRisk(item, cat.color)}
                                  aria-label={"Add "+(item.aspect||item.sub)}
                                  style={{ width:12, height:12, borderRadius:"50%", flexShrink:0, padding:0,
                                           background:T.surface, border:"1.5px solid "+col.head, cursor:"pointer" }}/>
                              )}
                              {/* Text — on a registered row it is a link to the (first) register entry */}
                              <div {...(isAdded ? clickable(()=>jump("risks", entries[0].id, item.id), "Open "+entries[0].ref+": "+item.sub) : {})}
                                style={{ flex:1, minWidth:0, opacity:isAdded?0.6:1, cursor:isAdded?"pointer":undefined }}>
                                <span style={{ fontSize:12, fontWeight:500, color:T.text,
                                               textDecoration:isSkipped?"line-through":undefined,
                                               marginRight:8 }}>{item.sub}</span>
                                <span style={{ fontSize:11, color:T.muted }}>{item.hint}</span>
                              </div>
                              {/* One reference per entry (each jumps to the register), then "+" for another entry */}
                              {entries.map(a=>(
                                <button key={a.id} className="hit" onClick={()=>jump("risks", a.id, item.id)}
                                  aria-label={"Open "+a.ref+" in the Risks register"} title="Open in the Risks register"
                                  style={refChip(T.tealBg, T.teal, T.tealBd)}>
                                  {a.ref}
                                </button>
                              ))}
                              {isAdded&&(
                                <button className="hit" onClick={()=>startRisk(item, cat.color)}
                                  aria-label={"Add another entry for "+item.sub} title="Add another entry for this guide word"
                                  style={addMore}>
                                  +
                                </button>
                              )}
                              {!isAdded&&(
                                <button onClick={()=>toggleSkip(item.id)}
                                  style={{ fontSize:11, padding:"2px 8px", borderRadius:12,
                                           border:"1px solid "+T.border, background:"transparent",
                                           color:isSkipped?T.muted:T.faint, cursor:"pointer",
                                           flexShrink:0, fontFamily:T.sans }}>
                                  {isSkipped?"Undo":"Skip"}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* ══ OPPORTUNITIES GUIDE — scope-based checklist ══════════════════════ */}
        {view === "guide" && mode === "opps" && (() => {
          const ALL_OPP_BTNS = [...OPP_SCOPE1_BUTTONS, ...OPP_SCOPE2_BUTTONS, ...OPP_SCOPE3_BUTTONS];
          const totalOpp=ALL_OPP_BTNS.length;
          const skippedOpp=ALL_OPP_BTNS.filter(b=>skipped["opp_"+b.id]).length;
          const doneOpp=ALL_OPP_BTNS.filter(b=>oppsOf(b.id).length>0||skipped["opp_"+b.id]).length;
          const pctOpp=totalOpp>0?Math.round(doneOpp/totalOpp*100):0;

          const renderScopeChecklist = (skey, col, title, scopeSub, btns, mkOnClick) => {
            const filtered2=btns;
            const open=expanded[skey]!==false;
            const addr=filtered2.filter(b=>oppsOf(b.id).length>0||skipped["opp_"+b.id]).length;
            return(
              <div key={skey} style={{marginBottom:6}}>
                <div {...clickable(()=>toggleCat(skey), title)} aria-expanded={open}
                  style={{display:"flex",alignItems:"center",gap:10,
                    padding:"8px 14px",background:col.bg,
                    border:"1px solid "+col.border,
                    borderLeft:"3px solid "+col.head,
                    borderRadius:6,cursor:"pointer",userSelect:"none",
                    marginBottom:open?2:0}}>
                  <div style={{flex:1,minWidth:0}}>
                    <span style={{fontSize:13,fontWeight:600,color:col.head}}>{title}</span>
                    <span style={{fontSize:11,color:T.muted,marginLeft:10}}>{scopeSub}</span>
                  </div>
                  <span style={{fontSize:11,padding:"2px 8px",borderRadius:10,flexShrink:0,
                    background:addr===filtered2.length&&filtered2.length>0?T.greenBg:addr>0?T.tealBg:T.slateBg,
                    color:addr===filtered2.length&&filtered2.length>0?T.green:addr>0?T.teal:T.faint,
                    border:"1px solid "+(addr===filtered2.length&&filtered2.length>0?T.greenBd:addr>0?T.tealBd:T.border)}}>
                    {addr}/{filtered2.length}
                  </span>
                  <span style={{fontSize:11,color:T.faint}}>{open?"▾":"▸"}</span>
                </div>
                {open&&(
                  <div style={{borderLeft:"3px solid "+col.border,marginLeft:6,paddingLeft:4}}>
                    {filtered2.map(btn=>{
                      const label=btn.label.replace("\n"," ");
                      const entries=oppsOf(btn.id);
                      const isAdded=entries.length>0;
                      const isSkipped=!!skipped["opp_"+btn.id];
                      return(
                        <div key={btn.id} data-row={btn.id} style={{display:"flex",alignItems:"center",gap:8,
                          padding:"6px 10px",borderRadius:5,
                          borderBottom:"1px solid "+T.rowBd}}>
                          {isAdded||isSkipped ? (
                            <div style={{width:12,height:12,borderRadius:"50%",flexShrink:0,
                              background:isAdded?T.green:T.border,
                              border:"1.5px solid "+(isAdded?T.greenBd:T.muted)}}/>
                          ) : (
                            <button className="hit" onClick={mkOnClick(btn)}
                              aria-label={"Add "+label}
                              style={{width:12,height:12,borderRadius:"50%",flexShrink:0,padding:0,
                                background:T.surface,border:"1.5px solid "+col.head,cursor:"pointer"}}/>
                          )}
                          <div style={{flex:1,minWidth:0,display:"flex",alignItems:"center",gap:7}}>
                            {/* Text — on a registered row it is a link to the (first) register entry */}
                            <div {...(isAdded ? clickable(()=>jump("opportunities", entries[0].id, btn.id), "Open "+entries[0].ref+": "+label) : {})}
                              style={{minWidth:0,opacity:isAdded?0.6:1,cursor:isAdded?"pointer":undefined}}>
                              <span style={{fontSize:12,fontWeight:500,color:T.text,
                                textDecoration:isSkipped?"line-through":undefined,marginRight:8}}>
                                {label}
                              </span>
                              <span style={{fontSize:11,color:T.muted}}>{btn.sub}</span>
                            </div>
                            {/* The template's guide words for this category, shown on hover / focus */}
                            <GuideWordsHint btn={btn} color={col}/>
                          </div>
                          {/* One reference per entry (each jumps to the register), then "+" for another entry */}
                          {entries.map(o=>(
                            <button key={o.id} className="hit" onClick={()=>jump("opportunities", o.id, btn.id)}
                              aria-label={"Open "+o.ref+" in the Opportunities register"} title="Open in the Opportunities register"
                              style={refChip(T.purpleBg, T.purple, T.purpleBd)}>
                              {o.ref}
                            </button>
                          ))}
                          {isAdded&&(
                            <button className="hit" onClick={mkOnClick(btn)}
                              aria-label={"Add another entry for "+label} title="Add another entry for this category"
                              style={addMore}>
                              +
                            </button>
                          )}
                          {!isAdded&&(
                            <button onClick={()=>toggleSkip("opp_"+btn.id)}
                              style={{fontSize:11,padding:"2px 8px",borderRadius:12,
                                border:"1px solid "+T.border,background:"transparent",
                                color:isSkipped?T.muted:T.faint,cursor:"pointer",
                                flexShrink:0,fontFamily:T.sans}}>
                              {isSkipped?"Undo":"Skip"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          };

          // Two views of the same template sheet: the checklist used in the workshop, and the
          // read-only disciplines / phase-of-savings table
          const viewSwitch = (
            <div role="group" aria-label="Opportunity screening view" style={{display:"flex",gap:4,marginBottom:"0.9rem"}}>
              {[["checklist","Checklist"],["disciplines","Disciplines & phases"]].map(([k,l])=>(
                <button key={k} type="button" aria-pressed={oppView===k} onClick={()=>setOppView(k)}
                  style={{padding:"4px 12px",fontSize:11,borderRadius:12,cursor:"pointer",fontFamily:T.sans,
                    fontWeight:oppView===k?600:400,
                    border:"1px solid "+(oppView===k?T.purpleBd:T.border),
                    background:oppView===k?T.purpleBg:"transparent",
                    color:oppView===k?T.purple:T.muted}}>
                  {l}
                </button>
              ))}
            </div>
          );
          if (oppView === "disciplines") return (<div>{viewSwitch}<OppDisciplinesGuide/></div>);

          return(
            <div>
              {viewSwitch}
              {/* Overall progress */}
              <div style={{marginBottom:"1rem"}}>
                <div style={{height:4,background:T.border,borderRadius:2,overflow:"hidden",marginBottom:5}}>
                  <div style={{height:4,width:pctOpp+"%",background:T.purple,borderRadius:2,transition:"width 0.3s"}}/>
                </div>
                <div style={{display:"flex",justifyContent:"space-between"}}>
                  <span style={{fontSize:11,color:T.muted}}>{doneOpp} of {totalOpp} opportunities addressed</span>
                  {skippedOpp>0&&<span style={{fontSize:11,color:T.muted}}>{skippedOpp} skipped</span>}
                </div>
              </div>
              {/* One checklist per scope; a button's type is "<scope> — <label>" (only Scope 1 buttons carry a GHG line) */}
              {OPP_SCOPES.map((s, i) => renderScopeChecklist("opp_scope"+(i+1), COLOR_MAP[s.color], s.title, s.sub, s.buttons,
                btn=>()=>prefillOppScope(s.key+" — "+btn.label.replace("\n"," "), btn.ghgId?[btn.ghgId]:[], s.color, btn.id)))}
            </div>
          );
        })()}

        {/* ══ RISK FORM ════════════════════════════════════════════════════════════ */}
        {view === "form" && isRisks && (
          <div>
            <h3 style={{ margin:"0 0 1rem", fontSize:14, fontWeight:600, color:T.red }}>
              Risk screening
            </h3>
            <AspectFormFields form={riskForm} set={setRF}
              legal={{ notes:{ ...(project.legalRefNotes||{}), ...riskNotes },
                       setNote:(k, v) => setRiskNotes(p => ({ ...p, [k]:v })) }}/>
            <div style={SAVE_ROW}>
              <AspectRequiredHint form={riskForm}/>
              {/* Clear starts the same guide word again; the form is never detached from its guide word */}
              <Btn onClick={() => { const it = riskItemById(riskForm._screeningId); if (it) startRisk(it, riskForm._color); }}>Clear</Btn>
              <button onClick={saveRisk} disabled={aspectIncomplete(riskForm)}
                style={{ padding:"7px 14px", borderRadius:6, border:"none", background:T.red, color:"#fff",
                         cursor:aspectIncomplete(riskForm)?"not-allowed":"pointer", fontSize:12,
                         fontFamily:T.sans, fontWeight:500, opacity:aspectIncomplete(riskForm)?0.45:1 }}>
                Save to risks register
              </button>
            </div>
          </div>
        )}

        {/* ══ OPPORTUNITY FORM ═════════════════════════════════════════════════════ */}
        {view === "form" && mode === "opps" && (
          <div>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"1rem" }}>
              <h3 style={{ margin:0, fontSize:14, fontWeight:600, color:T.purple }}>Opportunity screening</h3>
  
            </div>
            <OppFormBody f={oppForm} setF={setOppForm} onSave={saveOpp}
              onCancel={toGuide}
              saveLabel="Save to opportunities register"/>
          </div>
        )}

      </div>
    </div>
  );
}

// ── Disciplines & phases — Screening → Opportunities, second view ──────────────
// Read-only reference, laid out like the "Sustainability opportunities" sheet of the screening
// template: one row per guide word, an x where the template marks a discipline or a phase.
function OppDisciplinesGuide() {
  const scopeCol = s => s.startsWith("Scope 1") ? COLOR_MAP.red : s.startsWith("Scope 2") ? COLOR_MAP.blue : COLOR_MAP.teal;
  const th = { padding:"6px 5px", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data, color:T.muted,
               borderBottom:"1px solid "+T.border, letterSpacing:"0.04em", textTransform:"uppercase",
               background:T.surface2, verticalAlign:"bottom", lineHeight:1.3 };
  const mark = (key, on, label, firstOfGroup) => (
    <td key={key} data-on={on?"1":"0"} aria-label={label}
      style={{ textAlign:"center", padding:"5px 4px", fontFamily:T.mono, fontSize:12, fontWeight:700,
               color:T.teal, background:on?T.tealBg:undefined,
               borderLeft:(firstOfGroup?"2px solid "+T.border:"1px solid "+T.rowBd) }}>
      {on ? "x" : ""}
    </td>
  );
  return (
    <div>
      <div style={{ marginBottom:"0.9rem" }}>
        <h3 style={{ margin:"0 0 2px", fontSize:14, fontWeight:700, color:T.text }}>Disciplines and phases guide</h3>
        <p style={{ margin:0, fontSize:12, color:T.muted, maxWidth:780, lineHeight:1.55 }}>
          For each opportunity guide word: which disciplines to involve, and the phase in which the saving falls.
        </p>
      </div>
      <div style={{ overflowX:"auto", borderRadius:8, border:"1px solid "+T.border, background:T.surface }}>
        <table style={{ borderCollapse:"collapse", fontSize:12, fontFamily:T.sans, width:"100%", minWidth:1320 }}>
          <thead>
            <tr>
              <th rowSpan={2} style={{ ...th, textAlign:"left", padding:"6px 12px", minWidth:170 }}>Category</th>
              <th rowSpan={2} style={{ ...th, textAlign:"left", padding:"6px 12px", minWidth:300 }}>Guide word</th>
              <th colSpan={OPP_DISCIPLINES.length} style={{ ...th, textAlign:"center", borderLeft:"2px solid "+T.border }}>Disciplines involved</th>
              <th colSpan={OPP_SAVING_PHASES.length} style={{ ...th, textAlign:"center", borderLeft:"2px solid "+T.border }}>Phase of savings</th>
            </tr>
            <tr>
              {OPP_DISCIPLINES.map((d, k) => (
                <th key={d} style={{ ...th, width:66, textAlign:"center", borderLeft:(k===0?"2px solid "+T.border:"1px solid "+T.rowBd) }}>{d}</th>
              ))}
              {OPP_SAVING_PHASES.map((p, k) => (
                <th key={p} style={{ ...th, width:92, textAlign:"center", borderLeft:(k===0?"2px solid "+T.border:"1px solid "+T.rowBd) }}>{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OPP_GUIDE.map(c => {
              const col = scopeCol(c.scope);
              // The template's own guide words only: words added from other sources carry no marks
              const words = c.words.filter(wd => wd.d && wd.p);
              return words.map((wd, i) => (
                <tr key={c.id+"-"+i} style={{ borderTop:"1px solid "+(i===0?T.border:T.rowBd) }}>
                  {i===0 && (
                    <td rowSpan={words.length}
                      style={{ padding:"8px 12px", verticalAlign:"top", background:col.bg, borderLeft:"3px solid "+col.head }}>
                      <div style={{ fontFamily:T.mono, fontSize:TYPE.data, color:col.head, marginBottom:2 }}>{c.scope}</div>
                      <div style={{ fontWeight:600, color:col.head, lineHeight:1.35 }}>{c.category}</div>
                      {c.sub && <div style={{ fontSize:11, color:T.muted, marginTop:2, lineHeight:1.4 }}>{c.sub}</div>}
                    </td>
                  )}
                  <td style={{ padding:"6px 12px", lineHeight:1.45, color:T.text }}>
                    {wd.t}
                    {wd.eg && wd.eg.map((e, j) => (
                      <div key={j} style={{ fontSize:11, color:T.muted, paddingLeft:10 }}>{e}</div>
                    ))}
                  </td>
                  {OPP_DISCIPLINES.map((d, k) => mark("d"+k, wd.d[k]==="1", d+": "+(wd.d[k]==="1"?"involved":"not marked"), k===0))}
                  {OPP_SAVING_PHASES.map((p, k) => mark("p"+k, wd.p[k]==="1", p+": "+(wd.p[k]==="1"?"saving":"not marked"), k===0))}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Project view ──────────────────────────────────────────────────────────────

// ── Waste handling data model ─────────────────────────────────────────────────
const WASTE_FRACTIONS = [
  { fraction:"Packaging",                       products:["paper, cardboard","plastic","wood"] },
  { fraction:"Cables",                          products:["cables"] },
  { fraction:"WEEE",                            products:["Electrical and Electrical Equipment"] },
  { fraction:"Metals",                          products:["structures and supports"] },
  { fraction:"Plastics",                        products:["PVC plastic"] },
  { fraction:"Chemicals",                       products:["waste oil","lubrication, grease","solvent, paint, glue","spray cans","acid","gas containers"] },
  { fraction:"Material containing heavy metals",products:["batteries"] },
  { fraction:"Pipes and systems",               products:["containing TENORM"] },
  { fraction:"Hydrocarbons",                    products:["hydrocarbons"] },
  { fraction:"Insulation",                      products:["containing brominated fire retardants (Chartec etc)","containing asbestos"] },
];
const WASTE_PHILOSOPHY = [
  "Reduce the consumption of resource intensive products",
  "Choose products with minimal, but still adequate, packaging",
  "Reduce waste with hazardous substances by selecting alternative products",
  "Choose products with a long lifetime",
  "Choose products that can be recovered",
  "Choose products made of recovered materials",
  "Waste to energy (energy recovery)",
  "Require implementation of BAT",
  "Preventive maintenance",
  "Start-up, shutdown, and maintenance procedures that consider waste reduction",
  "Avoid degassing and drying out of solvents and paints",
  "Avoid corrosion which will lead to waste production",
  "Check for damage on received goods",
  "Proper emptying of packaging such as cans, barrels, bottles, sacks, etc.",
  "For supplier contracts, make contractual demands of return schemes and reusable packaging",
  "Reduce the use of disposable items",
];
// `solid` is the opaque fill for charts (funnel bands, tier bars) as opposed to
// the `-bg` tint. In this palette the semantic token is already opaque, so it
// equals `color` — the design mock only needed a separate mid-tone because it
// had no dark theme. Pair a solid fill with var(--bar-ink) for text on it (P21).
// Tier keys stay the OLD internal identifiers (Prevention/Recycling/Recovery/Disposal) —
// they're persisted verbatim in every row's `treatment` field (W2). Only the display
// `label` was refreshed to the terser Reduce/Reuse/Recycle/Recover/Residual wording;
// no stored data needs migrating.
const WASTE_HIERARCHY = [
  { key:"Prevention", label:"Reduce",   rank:1, color:"var(--green)", bg:"var(--green-bg)", bd:"var(--green-bd)", solid:"var(--green)", desc:"Avoid generating the waste in the first place" },
  { key:"Reuse",      label:"Reuse",    rank:2, color:"var(--teal)",  bg:"var(--teal-bg)",  bd:"var(--teal-bd)",  solid:"var(--teal)",  desc:"Reuse the material with little or no processing" },
  { key:"Recycling",  label:"Recycle",  rank:3, color:"var(--blue)",  bg:"var(--blue-bg)",  bd:"var(--blue-bd)",  solid:"var(--blue)",  desc:"Reprocess into new materials or products" },
  { key:"Recovery",   label:"Recover",  rank:4, color:"var(--amber)", bg:"var(--amber-bg)", bd:"var(--amber-bd)", solid:"var(--amber)", desc:"Energy recovery / incineration with energy capture" },
  { key:"Disposal",   label:"Residual", rank:5, color:"var(--red)",   bg:"var(--red-bg)",   bd:"var(--red-bd)",   solid:"var(--red)",   desc:"Landfill or other final disposal (least preferred)" },
];
const WASTE_UNITS = ["kg","tonne","m³","L","pcs"];
// Only mass units convert to tonnes; m³/L/pcs are disclosed as excluded, never silently zeroed (W3).
const WASTE_MASS_UNITS = ["kg","tonne"];
const WASTE_CLASSES    = ["Hazardous","Non-hazardous","Inert"];
const WASTE_DOMAINS    = ["Offshore","Onshore","Industrial"];
const WASTE_STATUSES   = ["Active","Monitoring","Closed"];
const wasteClassTone = {
  "Hazardous":     { c:"var(--red)",   bg:"var(--red-bg)",   bd:"var(--red-bd)"   },
  "Non-hazardous": { c:"var(--slate)", bg:"var(--slate-bg)", bd:"var(--slate-bd)" },
  "Inert":         { c:"var(--green)", bg:"var(--green-bg)", bd:"var(--green-bd)" },
};
// The three quantity buckets are phase-scoped ("Construction / Installation",
// "Start-up / Shut-down", "Normal Operation"). The EPCIC tag selects which one
// the register grid types into; the drawer still exposes all three (W5).
const bucketForPhase = (phase) =>
  phase === "Commissioning"              ? "startup"
  : phase === "Operations & Maintenance" ? "operation"
  : "construction";

// ── EWC waste catalogue (W4) ─────────────────────────────────────────────────
// European Waste Catalogue. A trailing * marks a hazardous entry; `tier` is the
// typical highest-achievable route (a smart default, still editable after pick).
// Authored with the design mock's tier keys, translated once here to the app's
// persisted WASTE_HIERARCHY keys — saved `treatment` strings are never rewritten (W2).
const WASTE_TIER_FROM_CATALOGUE = { Prevent:"Prevention", Reuse:"Reuse", Recycle:"Recycling", Recover:"Recovery", Dispose:"Disposal" };
const WASTE_CATALOGUE = [
  // Construction & demolition (17)
  { name:"Concrete", ewc:"17 01 01", cls:"Inert", tier:"Recycle" },
  { name:"Bricks", ewc:"17 01 02", cls:"Inert", tier:"Recycle" },
  { name:"Tiles & ceramics", ewc:"17 01 03", cls:"Inert", tier:"Recycle" },
  { name:"Concrete & rubble (mixed inert)", ewc:"17 01 07", cls:"Inert", tier:"Recycle" },
  { name:"Excavation spoil (clean soil & stones)", ewc:"17 05 04", cls:"Inert", tier:"Reuse" },
  { name:"Soil & stones containing hazardous substances", ewc:"17 05 03*", cls:"Hazardous", tier:"Dispose" },
  { name:"Dredging spoil", ewc:"17 05 06", cls:"Inert", tier:"Reuse" },
  { name:"Mixed construction & demolition waste", ewc:"17 09 04", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Timber & pallets", ewc:"17 02 01", cls:"Non-hazardous", tier:"Reuse" },
  { name:"Glass", ewc:"17 02 02", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Plastic", ewc:"17 02 03", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Bituminous mixtures (asphalt)", ewc:"17 03 02", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Coal-tar-bound asphalt", ewc:"17 03 01*", cls:"Hazardous", tier:"Dispose" },
  { name:"Scrap steel & iron", ewc:"17 04 05", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Copper, bronze & brass", ewc:"17 04 01", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Aluminium", ewc:"17 04 02", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Mixed metals", ewc:"17 04 07", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Cables (non-hazardous)", ewc:"17 04 11", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Insulation containing asbestos", ewc:"17 06 01*", cls:"Hazardous", tier:"Dispose" },
  { name:"Gypsum / plasterboard", ewc:"17 08 02", cls:"Non-hazardous", tier:"Recycle" },
  // Packaging & absorbents (15)
  { name:"Paper & cardboard packaging", ewc:"15 01 01", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Plastic packaging", ewc:"15 01 02", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Wooden packaging", ewc:"15 01 03", cls:"Non-hazardous", tier:"Reuse" },
  { name:"Mixed packaging", ewc:"15 01 06", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Packaging with hazardous residues", ewc:"15 01 10*", cls:"Hazardous", tier:"Dispose" },
  { name:"Oily rags & absorbents", ewc:"15 02 02*", cls:"Hazardous", tier:"Dispose" },
  { name:"Absorbents (uncontaminated)", ewc:"15 02 03", cls:"Non-hazardous", tier:"Recycle" },
  // Drilling & hydrocarbon (01, 13, 16)
  { name:"Drill cuttings (oil-based mud)", ewc:"01 05 05*", cls:"Hazardous", tier:"Recover" },
  { name:"Drilling muds (hazardous)", ewc:"01 05 06*", cls:"Hazardous", tier:"Recover" },
  { name:"Oil / water separator sludge", ewc:"13 05 02*", cls:"Hazardous", tier:"Recover" },
  { name:"Produced-water slops (oily water)", ewc:"13 05 07*", cls:"Hazardous", tier:"Recover" },
  { name:"Waste hydraulic oil", ewc:"13 01 10*", cls:"Hazardous", tier:"Recover" },
  { name:"Waste engine / gear oil", ewc:"13 02 05*", cls:"Hazardous", tier:"Recover" },
  { name:"Oil filters", ewc:"16 01 07*", cls:"Hazardous", tier:"Recover" },
  // Chemicals & process (14, 16, 06, 08)
  { name:"Spent halogenated solvents", ewc:"14 06 02*", cls:"Hazardous", tier:"Recover" },
  { name:"Spent solvents (other)", ewc:"14 06 03*", cls:"Hazardous", tier:"Recover" },
  { name:"Spent catalyst (hazardous metals)", ewc:"16 08 02*", cls:"Hazardous", tier:"Recycle" },
  { name:"Laboratory chemicals", ewc:"16 05 06*", cls:"Hazardous", tier:"Dispose" },
  { name:"Waste acids", ewc:"06 01 06*", cls:"Hazardous", tier:"Dispose" },
  { name:"Waste alkalis", ewc:"06 02 05*", cls:"Hazardous", tier:"Dispose" },
  { name:"Paint & varnish waste", ewc:"08 01 11*", cls:"Hazardous", tier:"Dispose" },
  // Equipment, batteries, tyres (16)
  { name:"WEEE — hazardous components", ewc:"16 02 13*", cls:"Hazardous", tier:"Recycle" },
  { name:"WEEE / electronics (non-hazardous)", ewc:"16 02 14", cls:"Non-hazardous", tier:"Recycle" },
  { name:"Lead-acid batteries", ewc:"16 06 01*", cls:"Hazardous", tier:"Recycle" },
  { name:"Ni-Cd batteries", ewc:"16 06 02*", cls:"Hazardous", tier:"Recycle" },
  { name:"Alkaline batteries", ewc:"16 06 04", cls:"Non-hazardous", tier:"Recycle" },
  { name:"End-of-life tyres", ewc:"16 01 03", cls:"Non-hazardous", tier:"Recover" },
  // Blasting & inert process (12)
  { name:"Sandblast grit (non-hazardous)", ewc:"12 01 17", cls:"Non-hazardous", tier:"Dispose" },
  { name:"Blasting media (hazardous)", ewc:"12 01 16*", cls:"Hazardous", tier:"Dispose" },
  // Municipal & organic (20)
  { name:"Mixed non-recyclable / municipal", ewc:"20 03 01", cls:"Non-hazardous", tier:"Dispose" },
  { name:"Food / canteen waste", ewc:"20 01 08", cls:"Non-hazardous", tier:"Recover" },
  // Specialist
  { name:"NORM scale (low-specific-activity)", ewc:"— (NORM)", cls:"Hazardous", tier:"Dispose" },
].map(e => ({ ...e, tier: WASTE_TIER_FROM_CATALOGUE[e.tier] || e.tier }));

// Token-AND over name + EWC + class, ranked by prefix / word-start / EWC match.
// Empty query returns the head of the list.
function searchCatalogue(q, limit = 8) {
  const s = (q || "").trim().toLowerCase();
  if (!s) return WASTE_CATALOGUE.slice(0, limit);
  const toks = s.split(/\s+/);
  const ewcQ = s.replace(/\s/g, "");
  const out = [];
  for (const e of WASTE_CATALOGUE) {
    const name = e.name.toLowerCase();
    const hay = name + " " + e.ewc.toLowerCase() + " " + e.cls.toLowerCase();
    if (!toks.every(t => hay.includes(t))) continue;
    let score = 30 - Math.min(26, name.length / 3);
    if (name.startsWith(s)) score += 100;
    else if (name.split(/[\s(/&]+/).some(w => w.startsWith(toks[0]))) score += 55;
    if (e.ewc.toLowerCase().replace(/\s/g, "").startsWith(ewcQ)) score += 75;
    out.push({ e, score });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit).map(x => x.e);
}

// ── Row schema (W1) ──────────────────────────────────────────────────────────
// Additive only: the three phase-quantity buckets are the tonnage source and
// are never dropped. New fields default to "" rather than undefined so no
// consumer crashes on a project saved before this patch.
const WASTE_ROW_DEFAULTS = {
  ref:"", ewc:"", cls:"Non-hazardous", phase:"", domain:"", status:"Active",
  carrier:"", consign:"", route:"", avoided:false,
  construction:"", startup:"", operation:"", unit:"kg",
  treatment:"", methods:[], measures:"",
};

// Seeded register — the standard streams a mixed-domain capital project carries
// (offshore O&G · onshore infra · industrial). Quantities are tonnes, landed in
// the bucket implied by the stream's EPCIC phase. `fraction` keeps the app's
// grouping and filter working over the new content.
const WASTE_SEED_STREAMS = [
  { n:1,  product:"Drill cuttings (oil-based mud)", fraction:"Hydrocarbons",                  ewc:"01 05 05*", cls:"Hazardous",     treatment:"Recovery",  phase:"Operations & Maintenance", domain:"Offshore",   qty:4200, route:"Skip & ship · re-injection",    status:"Active" },
  { n:2,  product:"Produced-water slops",           fraction:"Hydrocarbons",                  ewc:"13 05 07*", cls:"Hazardous",     treatment:"Recovery",  phase:"Operations & Maintenance", domain:"Offshore",   qty:1850, route:"Slops treatment · SAR",         status:"Active" },
  { n:3,  product:"Scrap steel & metals",           fraction:"Metals",                        ewc:"17 04 05",  cls:"Non-hazardous", treatment:"Recycling", phase:"Construction",             domain:"Onshore",    qty:980,  route:"Metals reclaim · Stena",        status:"Active" },
  { n:4,  product:"Excavation spoil (clean)",       fraction:"Other",                         ewc:"17 05 04",  cls:"Inert",         treatment:"Reuse",     phase:"Construction",             domain:"Onshore",    qty:5200, route:"On-site reuse · earthworks",    status:"Active" },
  { n:5,  product:"Timber & pallets",               fraction:"Packaging",                     ewc:"15 01 03",  cls:"Non-hazardous", treatment:"Reuse",     phase:"Construction",             domain:"Onshore",    qty:200,  route:"Reuse · adjacent project",      status:"Active" },
  { n:6,  product:"Mixed packaging",                fraction:"Packaging",                     ewc:"15 01 06",  cls:"Non-hazardous", treatment:"Recycling", phase:"Procurement",              domain:"Onshore",    qty:90,   route:"MRF · Norsk Gjenvinning",       status:"Active" },
  { n:7,  product:"Spent solvents",                 fraction:"Chemicals",                     ewc:"14 06 03*", cls:"Hazardous",     treatment:"Recovery",  phase:"Operations & Maintenance", domain:"Industrial", qty:64,   route:"Energy recovery · Returkraft",  status:"Monitoring" },
  { n:8,  product:"Oily rags & absorbents",         fraction:"Chemicals",                     ewc:"15 02 02*", cls:"Hazardous",     treatment:"Disposal",  phase:"Operations & Maintenance", domain:"Industrial", qty:39,   route:"Hazardous incineration",        status:"Monitoring" },
  { n:9,  product:"Spent catalyst",                 fraction:"Chemicals",                     ewc:"16 08 02*", cls:"Hazardous",     treatment:"Recycling", phase:"Operations & Maintenance", domain:"Industrial", qty:210,  route:"Metals reclaim · BASF",         status:"Active" },
  { n:10, product:"NORM scale",                     fraction:"Pipes and systems",             ewc:"— (NORM)",  cls:"Hazardous",     treatment:"Disposal",  phase:"Operations & Maintenance", domain:"Offshore",   qty:27,   route:"Specialist · NORM disposal",    status:"Monitoring" },
  { n:11, product:"Concrete & rubble",              fraction:"Other",                         ewc:"17 01 01",  cls:"Inert",         treatment:"Recycling", phase:"Construction",             domain:"Onshore",    qty:3400, route:"Crush & recycle · aggregate",   status:"Active" },
  { n:12, product:"Food / canteen waste",           fraction:"Other",                         ewc:"20 01 08",  cls:"Non-hazardous", treatment:"Recovery",  phase:"Operations & Maintenance", domain:"Offshore",   qty:56,   route:"Anaerobic digestion",           status:"Active" },
  { n:13, product:"WEEE / electronics",             fraction:"WEEE",                          ewc:"16 02 14",  cls:"Hazardous",     treatment:"Recycling", phase:"Decommissioning",          domain:"Offshore",   qty:18,   route:"WEEE reclaim · Stena",          status:"Active" },
  { n:14, product:"Spent batteries",                fraction:"Material containing heavy metals", ewc:"16 06 01*", cls:"Hazardous",  treatment:"Recycling", phase:"Operations & Maintenance", domain:"Industrial", qty:9,    route:"Battery reclaim",               status:"Closed" },
  { n:15, product:"Sandblast grit",                 fraction:"Other",                         ewc:"12 01 17",  cls:"Non-hazardous", treatment:"Disposal",  phase:"Construction",             domain:"Onshore",    qty:860,  route:"Inert landfill · NOAH",         status:"Active" },
  { n:16, product:"Avoided single-use formwork",    fraction:"Other",                         ewc:"—",         cls:"Inert",         treatment:"Prevention",phase:"Engineering",              domain:"Onshore",    qty:320,  route:"Design substitution (avoided)", status:"Active" },
  { n:17, product:"Mixed non-recyclable",           fraction:"Other",                         ewc:"20 03 01",  cls:"Non-hazardous", treatment:"Disposal",  phase:"Construction",             domain:"Onshore",    qty:524,  route:"Residual landfill",             status:"Active" },
];
function migrateWasteRow(r) {
  const out = { ...WASTE_ROW_DEFAULTS, ...r };
  // Retire the boolean: read `hazardous` once, map to the three-way class, drop it.
  if (typeof r.hazardous === "boolean" && !r.cls) out.cls = r.hazardous ? "Hazardous" : "Non-hazardous";
  delete out.hazardous;
  if (!Array.isArray(out.methods)) out.methods = [];
  return out;
}
// Prevention IS the avoided-at-source case — derived, so a stale flag can't disagree (W2).
const isAvoidedRow = (r) => !!r.avoided || r.treatment === "Prevention";
// WS-### from max, never count+1, so a delete cannot cause a collision (Band 1 P4).
const nextWasteRef = (rows) => {
  const max = (rows||[]).reduce((m,r) =>
    Math.max(m, parseInt(String(r.ref||"").split("-").pop(), 10) || 0), 0);
  return "WS-" + String(max+1).padStart(3,"0");
};

function initWasteRows(existing) {
  const byId = {};
  (existing||[]).forEach(r => { if (r && r.id) byId[r.id] = r; });
  const seedIds = new Set();
  const rows = [];
  WASTE_SEED_STREAMS.forEach(s => {
    const num = String(s.n).padStart(3,"0");
    const id = "ws_" + num;
    seedIds.add(id);
    const bucket = bucketForPhase(s.phase);
    rows.push(migrateWasteRow({
      id, isStd:true, ref:"WS-"+num,
      product:s.product, fraction:s.fraction, ewc:s.ewc, cls:s.cls,
      treatment:s.treatment, phase:s.phase, domain:s.domain,
      route:s.route, status:s.status, unit:"tonne", [bucket]:String(s.qty),
      ...(byId[id] || {}),   // anything the user edited on this row wins
    }));
  });
  (existing||[]).filter(r => r && !r.isStd).forEach(r => rows.push(migrateWasteRow(r)));
  // Rows seeded by the PREVIOUS fraction/product taxonomy are no longer part of
  // the seed. Keep every one that carries data — as a user row, so it can be
  // edited or deleted — and drop only the empty placeholders. Nothing logged is lost.
  (existing||[]).filter(r => r && r.isStd && !seedIds.has(r.id)).forEach(r => {
    const hasData = ["construction","startup","operation"].some(f => parseFloat(r[f]) > 0)
      || r.treatment || (r.methods && r.methods.length) || r.measures || r.ewc;
    if (hasData) rows.push(migrateWasteRow({ ...r, isStd:false }));
  });
  return rows;
}

// ── Waste register shared controls (W4 · W5) ─────────────────────────────────
// Highlight the matched query tokens inside a catalogue name.
function CatHi({ text, q }) {
  const toks = (q||"").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return text;
  const esc = toks.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = String(text).split(new RegExp("("+esc.join("|")+")", "ig"));
  const set = new Set(toks);
  return parts.filter(p => p !== "").map((p,i) => set.has(p.toLowerCase())
    ? <span key={i} style={{ color:T.teal, fontWeight:600 }}>{p}</span>
    : <React.Fragment key={i}>{p}</React.Fragment>);
}

// Smart-search combobox over the EWC catalogue. Picking an entry auto-pairs
// EWC code, hazard class and default hierarchy tier — all still editable after.
// Free text is preserved as a custom stream, so this never blocks like a select.
function CatalogueCombo({ value, onText, onPick, placeholder, compact, idBase="wcat" }) {
  const [open, setOpen] = useState(false);
  const [foc,  setFoc]  = useState(false);
  const [hi,   setHi]   = useState(0);
  const wrapRef  = React.useRef(null);
  const inputRef = React.useRef(null);
  const results  = searchCatalogue(value, 8);

  useEffect(() => {
    if (!open) return;
    const onDoc = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const choose = (e) => { onPick(e); setOpen(false); if (inputRef.current) inputRef.current.focus(); };
  const onKey = (ev) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (!open) { setOpen(true); setHi(0); return; }
      setHi(h => Math.min(results.length - 1, h + 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault(); setHi(h => Math.max(0, h - 1));
    } else if (ev.key === "Enter") {
      if (open && results[hi]) { ev.preventDefault(); choose(results[hi]); }
    } else if (ev.key === "Escape") {
      if (open) { ev.preventDefault(); setOpen(false); if (inputRef.current) inputRef.current.focus(); }
    }
  };

  const inputStyle = compact
    ? { width:"100%", boxSizing:"border-box", fontFamily:T.sans, fontSize:11, color:T.text,
        background: foc ? T.surface : "transparent",
        border:"1px solid "+(foc ? T.teal : "transparent"), borderRadius:4, padding:"6px 7px",
        transition:"border-color 0.15s" }
    : { width:"100%", boxSizing:"border-box", fontFamily:T.sans, fontSize:13, color:T.text,
        background:T.surface, border:"1px solid "+(foc ? T.teal : T.border), borderRadius:5,
        padding:"6px 10px", transition:"border-color 0.15s" };

  return (
    <div ref={wrapRef} style={{ position:"relative" }}>
      <input ref={inputRef} value={value||""} placeholder={placeholder}
        role="combobox" aria-expanded={open} aria-controls={idBase+"-list"}
        aria-autocomplete="list" aria-activedescendant={open && results[hi] ? idBase+"-opt-"+hi : undefined}
        onChange={e => { onText(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => { setFoc(true); setOpen(true); }}
        onBlur={() => setFoc(false)}
        onKeyDown={onKey} style={inputStyle}/>
      {open && (
        <div id={idBase+"-list"} role="listbox" aria-label="Waste catalogue"
          style={{ position:"absolute", left:0, right:0, top:"calc(100% + 4px)", zIndex:40,
            minWidth: compact ? 320 : 0, background:T.surface, border:"1px solid "+T.border,
            borderRadius:7, boxShadow:"var(--shadow-menu)", overflow:"hidden" }}>
          <div style={{ padding:"6px 11px", borderBottom:"1px solid "+T.rowBd, background:T.surface2,
            display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted, letterSpacing:"0.08em", textTransform:"uppercase" }}>
              {(value||"").trim() ? results.length + " match" + (results.length===1?"":"es") : "Standard streams"}
            </span>
            <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted, letterSpacing:"0.06em" }}>STREAM · EWC</span>
          </div>
          <div style={{ maxHeight:264, overflowY:"auto" }}>
            {results.length === 0 && (
              <div style={{ padding:"11px 12px", fontSize:11, color:T.muted, lineHeight:1.5 }}>
                No catalogue match — keep typing to record{" "}
                <span style={{ color:T.text, fontWeight:500 }}>“{value}”</span> as a custom stream, then set its EWC manually.
              </div>
            )}
            {results.map((e,i) => {
              const hz = /\*/.test(e.ewc);
              const h  = WASTE_HIERARCHY.find(x => x.key === e.tier);
              return (
                <div key={e.ewc + e.name} id={idBase+"-opt-"+i} role="option" aria-selected={i===hi}
                  onMouseDown={ev => { ev.preventDefault(); choose(e); }} onMouseEnter={() => setHi(i)}
                  style={{ display:"flex", alignItems:"center", gap:10, padding:"7px 11px", cursor:"pointer",
                    background: i===hi ? T.tealBg : "transparent",
                    borderLeft:"2px solid "+(i===hi ? T.teal : "transparent") }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:500, color:T.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                      <CatHi text={e.name} q={value}/>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:3 }}>
                      {h && <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:TYPE.data, fontWeight:500, color:h.color }}>
                        <span style={{ width:6, height:6, borderRadius:3, background:h.solid }}/>{h.label}
                      </span>}
                      <span style={{ fontSize:TYPE.data, color:T.faint }}>·</span>
                      <span style={{ fontSize:TYPE.data, color: hz ? T.red : T.muted }}>{e.cls}</span>
                    </div>
                  </div>
                  <span style={{ fontFamily:T.mono, fontSize:11, fontWeight:500, letterSpacing:"0.05em",
                    color: hz ? T.red : T.teal, fontVariantNumeric:"tabular-nums", whiteSpace:"nowrap" }}>{e.ewc}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Free-text quick-edit cell for the waste register — click to focus, blur to
// commit (value already lives in project state via onChange, so there is no
// separate save step). Mirrors the drawer's input styling at table scale.
function WasteInlineText({ value, onChange, placeholder, mono, tint, align }) {
  const [f, setF] = useState(false);
  return (
    <input value={value==null?"":value} placeholder={placeholder}
      onFocus={()=>setF(true)} onBlur={()=>setF(false)}
      onChange={e=>onChange(e.target.value)}
      style={{ width:"100%", boxSizing:"border-box", fontFamily: mono?T.mono:T.sans, fontSize:12,
        color: tint || T.text, textAlign: align||"left", background: f?T.surface:"transparent",
        border:"1px solid "+(f?T.teal:"transparent"), borderRadius:4, padding:"5px 6px", outline:"none",
        fontVariantNumeric: mono?"tabular-nums":undefined }}/>
  );
}

// Chip-styled quick-edit dropdown for the waste register — a native <select>
// sits invisibly over the styled chip so it's a real, keyboard-operable form
// control (not a custom listbox). The chevron sits at reduced opacity by
// default and reaches full opacity on hover OR focus — never opacity:0 — so
// the control is discoverable without a mouse (Band 4 C2; this exact table
// had a hover-only affordance regression found and fixed here once already).
function WasteInlineChipSelect({ value, options, onChange, chip, ariaLabel }) {
  const [foc, setFoc] = useState(false);
  const [hov, setHov] = useState(false);
  const show = foc || hov;
  // A freshly-added stream starts with an empty phase/domain/treatment (W6 —
  // those are chosen in the drawer). Guarantee the current value always has a
  // matching <option> so the native control never silently drops it.
  const v = value || "";
  const optsFull = options.some(o => o.value === v) ? options : [{ value:v, label:"—" }, ...options];
  return (
    <div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{ position:"relative", display:"inline-flex", alignItems:"center", gap:4, padding:"3px 4px", borderRadius:5 }}>
      {chip}
      <svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke={T.faint} strokeWidth="1.6" strokeLinecap="round"
        style={{ opacity: show?1:0.35, transition:"opacity .12s", flexShrink:0 }}>
        <path d="M2 3.5l3 3 3-3"/>
      </svg>
      <select value={v} onChange={e=>onChange(e.target.value)}
        onFocus={()=>setFoc(true)} onBlur={()=>setFoc(false)} aria-label={ariaLabel}
        style={{ position:"absolute", inset:0, width:"100%", height:"100%", opacity:0, cursor:"pointer", border:"none", padding:0, margin:0 }}>
        {optsFull.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// Focusable "reveal the formula" popover for a KPI card — click/Enter to open,
// Escape or an outside click to close. Deliberately NOT hover-only: a
// mouseenter/mouseleave-only tooltip has no keyboard or touch equivalent,
// which this app's own accessibility bar (Band 4 C2, the drawer's focus-
// reachable fields) requires every informational affordance to clear.
function WasteStatFormula({ lines }) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} style={{ position:"absolute", top:8, right:8 }}>
      <button className="hit" onClick={()=>setOpen(o=>!o)} aria-label="Show formula" aria-expanded={open}
        style={{ width:16, height:16, borderRadius:"50%", border:"1px solid currentColor", background:"transparent",
          color:"inherit", opacity:0.55, fontSize:9, fontFamily:T.mono, fontWeight:700, cursor:"pointer",
          display:"flex", alignItems:"center", justifyContent:"center", padding:0, lineHeight:1 }}>i</button>
      {open && (
        <div style={{ position:"absolute", top:"calc(100% + 6px)", right:0, zIndex:50, minWidth:200,
          background:T.surface, border:"1px solid "+T.border, borderRadius:6, boxShadow:"var(--shadow-menu)", padding:"9px 11px" }}>
          <div style={{ fontFamily:T.mono, fontSize:9, fontWeight:600, color:T.faint, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:5 }}>Formula</div>
          {lines.map((l,i) => (
            <div key={i} style={{ fontFamily:T.sans, fontSize:11, lineHeight:1.5,
              fontWeight: i===0?500:400, color: i===0?T.text:i===1?T.teal:T.muted,
              fontVariantNumeric:"tabular-nums", whiteSpace:"nowrap" }}>{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── WasteTab component (needs useState, must be a real component not an IIFE) ──
// Directions 1 + 2 merged, per the chosen board: the hierarchy funnel sits
// directly above the register on ONE screen (no view switcher, no view state
// to persist — the tab has one shape). The funnel bands and the tier-breakdown
// rows both drive the SAME tier filter; class chips compose with it. Reference:
// reference/waste-d12.jsx (WasteHierarchyRegister).
function WasteTab({ project, onChange, notify }) {
  const [editId, setEditId]         = useState(null);
  // [] = All. Plain click = exclusive select (or clear if re-clicking the only
  // selected tier); ctrl/cmd-click adds or removes that tier from the selection.
  const [tierFilter, setTierFilter] = useState([]);
  const [clsFilter, setClsFilter]   = useState("All");  // class chips — composes with tierFilter
  const [armedDel, armDel]          = useArmedConfirm();
  const dialogRef = React.useRef(null);

  // Modal behaviour for the stream-editor drawer: focus in on open, trap Tab,
  // Escape to close, restore focus to the trigger on close.
  useEffect(() => {
    if (editId == null) return;
    const prevFocus = document.activeElement;
    const panel = dialogRef.current;
    const focusables = () => panel
      ? Array.from(panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
          .filter(el => !el.disabled && el.offsetParent !== null)
      : [];
    const first = focusables()[0];
    if (first) first.focus(); else if (panel) panel.focus();
    const onKey = e => {
      if (e.key === "Escape") { setEditId(null); return; }
      if (e.key === "Tab" && panel) {
        const f = focusables();
        if (f.length === 0) { e.preventDefault(); return; }
        const firstEl = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
  }, [editId]);

  const rows = initWasteRows(project.wasteRows);

  const save = (next) => onChange({ ...project, wasteRows: next });
  // Any edit gives the row its register identity — WS-### from max, so a delete
  // can never cause a collision (Band 1 P4).
  const updateRow = (id, patch) => {
    const fresh = nextWasteRef(rows);
    save(rows.map(r => r.id === id ? { ...r, ...patch, ref: r.ref || fresh } : r));
  };
  const addStream = () => {
    const id = "custom_" + Date.now();
    save([...rows, migrateWasteRow({ id, fraction:"", product:"", isStd:false, ref: nextWasteRef(rows) })]);
    setEditId(id);
  };
  const delStream = (id) => {
    const r = rows.find(x => x.id === id);
    save(rows.filter(x => x.id !== id));
    setEditId(null);
    if (notify) notify((r && r.ref ? r.ref : "Stream") + " deleted");
  };

  const rowTotal = (r) => ["construction","startup","operation"]
    .reduce((s,f) => s + (parseFloat(r[f]) || 0), 0);
  const isLogged = (r) => rowTotal(r) > 0 || r.treatment || (r.methods && r.methods.length) || r.measures || r.ewc;
  const hier = (key) => WASTE_HIERARCHY.find(h => h.key === key);

  // ── Tonnage-weighted aggregates (W3) ──────────────────────────────────────
  // Volumetric and count units cannot be summed into tonnes — they are excluded
  // and the exclusion is disclosed, never silently zeroed.
  const inTonnage = (r) => WASTE_MASS_UNITS.includes(r.unit || "kg");
  const toTonnes  = (r) => {
    if (!inTonnage(r)) return 0;
    const q = rowTotal(r);
    return r.unit === "tonne" ? q : q / 1000;
  };
  const fmtNb = (n, dp = 1) => Number(n || 0)
    .toLocaleString("nb-NO", { maximumFractionDigits: dp })
    .replace(/\s/g, " ");   // nb-NO groups with a (narrow) nbsp; \s covers both
  const fmtT = (n) => fmtNb(n, Math.abs(n) >= 100 ? 0 : 1) + " t";

  const logged   = rows.filter(isLogged);
  const physical = logged.filter(r => !isAvoidedRow(r));
  const totalT   = physical.reduce((a,r) => a + toTonnes(r), 0);
  const disposeT = physical.filter(r => r.treatment === "Disposal").reduce((a,r) => a + toTonnes(r), 0);
  const divertedT = totalT - disposeT;
  const diversionRate = totalT ? Math.round((divertedT / totalT) * 1000) / 10 : 0;
  const hazRows  = logged.filter(r => r.cls === "Hazardous");
  const hazT     = physical.filter(r => r.cls === "Hazardous").reduce((a,r) => a + toTonnes(r), 0);
  const excluded = logged.filter(r => !inTonnage(r) && rowTotal(r) > 0);
  const tierTotals = {}, tierCounts = {};
  WASTE_HIERARCHY.forEach(h => {
    const set = logged.filter(r => r.treatment === h.key);
    tierTotals[h.key] = set.reduce((a,r) => a + toTonnes(r), 0);
    tierCounts[h.key] = set.length;
  });
  const maxTier = Math.max(1, ...WASTE_HIERARCHY.map(h => tierTotals[h.key]));

  // ── Filter — funnel band ∪ breakdown row (tier) composes with class chips (W8) ──
  // add=true (ctrl/cmd-click) toggles k in/out of the selection; plain click
  // replaces the selection with just k, or clears it if k was the only one on.
  const pickTier = (k, add) => setTierFilter(prev => add
    ? (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k])
    : (prev.length === 1 && prev[0] === k ? [] : [k]));
  const visible = logged.filter(r =>
    (tierFilter.length === 0 || tierFilter.includes(r.treatment)) &&
    (clsFilter === "All" || r.cls === clsFilter));
  const visibleTonnes = visible.reduce((a,r) => a + toTonnes(r), 0);

  const card = { background:T.surface, border:"1px solid "+T.border, borderRadius:9, padding:"12px 14px" };
  const iw = { padding:"7px 10px", fontSize:13, borderRadius:6, border:"1px solid "+T.border,
    background:T.bg, color:T.text, fontFamily:T.sans, width:"100%", boxSizing:"border-box" };
  const lbl = { display:"block", fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
    textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:5 };
  const th = { padding:"9px 11px", textAlign:"left", color:T.muted, fontFamily:T.mono,
    fontSize:TYPE.data, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.06em", whiteSpace:"nowrap",
    background:T.surface2, borderBottom:"1px solid "+T.border, position:"sticky", top:0, zIndex:1 };
  const td = { padding:"8px 11px", borderBottom:"1px solid "+T.rowBd, verticalAlign:"middle", fontSize:12 };
  const chipBtn = (on) => ({ fontSize:11, padding:"4px 11px", borderRadius:14, cursor:"pointer", fontFamily:T.sans,
    border:"1px solid "+(on?T.teal:T.border), background:on?T.tealBg:"transparent",
    color:on?T.teal:T.muted, whiteSpace:"nowrap" });

  const editing = editId ? rows.find(r => r.id === editId) : null;

  const statusTone = {
    Active:     { c:T.green, bg:T.greenBg, bd:T.greenBd },
    Monitoring: { c:T.amber, bg:T.amberBg, bd:T.amberBd },
    Closed:     { c:T.slate, bg:T.slateBg, bd:T.slateBd },
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12, height:"100%" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexWrap:"wrap", flexShrink:0 }}>
        <div>
          <h2 style={{ margin:"0 0 2px", fontSize:15, fontWeight:700, color:T.text }}>Waste Stream Register</h2>
          <p style={{ margin:0, fontSize:12, color:T.muted }}>
            The funnel is the reading; the register is the record. Select a tier to filter the table below.
          </p>
        </div>
        <Btn variant="primary" onClick={addStream}>+ Add waste stream</Btn>
      </div>

      {/* KPI strip — 5 cards, tonnage-weighted (W3). Each carries a focusable "i"
          that reveals the formula behind the number — click/Enter to open,
          Escape or an outside click to close (never hover-only). */}
      <div style={{ display:"grid", gridTemplateColumns:WASTE_KPI_COLS, gap:8, flexShrink:0 }}>
        <div style={{ ...card, position:"relative" }}>
          <WasteStatFormula lines={[
            "Σ qty across mass-unit streams",
            fmtNb(totalT,1)+" t across "+physical.length+" stream"+(physical.length!==1?"s":""),
            excluded.length ? excluded.length+" stream"+(excluded.length!==1?"s":"")+" in non-mass units excluded — see note below" : "Every logged stream is in kg or tonnes",
          ]}/>
          <div style={{ fontSize:22, fontWeight:700, color:T.text, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>
            {fmtNb(totalT, 1)}<span style={{ fontSize:12, fontWeight:500, color:T.muted }}> t</span>
          </div>
          <div style={{ fontSize:TYPE.data, color:T.muted, marginTop:3, textTransform:"uppercase", letterSpacing:"0.05em" }}>Total logged</div>
          {excluded.length > 0 && (
            <div style={{ fontSize:TYPE.data, color:T.amber, marginTop:3 }}
              title={excluded.map(r => (r.product||r.fraction||"stream") + " (" + r.unit + ")").join(", ")}>
              {excluded.length} stream{excluded.length!==1?"s":""} not in tonnage
            </div>
          )}
        </div>
        <div style={{ ...card, background:T.tealBg, borderColor:T.tealBd, position:"relative" }}>
          <WasteStatFormula lines={[
            "Total − to residual",
            fmtNb(totalT,1)+" − "+fmtNb(disposeT,1)+" = "+fmtNb(divertedT,1)+" t",
            "Reuse + Recycle + Recover mass, tonnage-weighted",
          ]}/>
          <div style={{ fontSize:22, fontWeight:700, color:T.teal, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>
            {fmtNb(divertedT, 1)}<span style={{ fontSize:12, fontWeight:500, color:T.teal }}> t</span>
          </div>
          <div style={{ fontSize:TYPE.data, color:T.teal, marginTop:3, textTransform:"uppercase", letterSpacing:"0.05em" }}>Diverted from residual</div>
        </div>
        <div style={{ ...card, background:T.amberBg, borderColor:T.amberBd, position:"relative" }}>
          <WasteStatFormula lines={[
            "Σ qty where tier = Residual",
            fmtNb(disposeT,1)+" t across "+tierCounts["Disposal"]+" stream"+(tierCounts["Disposal"]!==1?"s":""),
            "Final treatment route",
          ]}/>
          <div style={{ fontSize:22, fontWeight:700, color:T.amber, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>
            {fmtNb(disposeT, 1)}<span style={{ fontSize:12, fontWeight:500, color:T.amber }}> t</span>
          </div>
          <div style={{ fontSize:TYPE.data, color:T.amber, marginTop:3, textTransform:"uppercase", letterSpacing:"0.05em" }}>To residual</div>
        </div>
        <div style={{ ...card, background: hazRows.length?T.redBg:T.surface, borderColor: hazRows.length?T.redBd:T.border, position:"relative" }}>
          <WasteStatFormula lines={[
            "Σ qty where class = Hazardous",
            fmtNb(hazT,1)+" t of "+fmtNb(totalT,1)+" t total",
            hazRows.length+" stream"+(hazRows.length!==1?"s":"")+" carry a Hazardous classification",
          ]}/>
          <div style={{ fontSize:22, fontWeight:700, color: hazRows.length?T.red:T.text, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>
            {fmtNb(hazT, 1)}<span style={{ fontSize:12, fontWeight:500, color:T.muted }}> t</span>
          </div>
          <div style={{ fontSize:TYPE.data, color:T.muted, marginTop:3, textTransform:"uppercase", letterSpacing:"0.05em" }}>Hazardous mass</div>
        </div>
        <div style={{ ...card, position:"relative" }}>
          <WasteStatFormula lines={[
            "count(logged rows)",
            logged.length+" streams · "+physical.length+" physical, "+(logged.length-physical.length)+" avoided",
            "A stream counts as logged once it has any quantity, treatment, method, note, or EWC entered",
          ]}/>
          <div style={{ fontSize:22, fontWeight:700, color:T.text, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>{logged.length}</div>
          <div style={{ fontSize:TYPE.data, color:T.muted, marginTop:3, textTransform:"uppercase", letterSpacing:"0.05em" }}>Waste streams</div>
        </div>
      </div>

      {/* Funnel + diversion — fixed height; never scrolls (W7). Side by side, about 1.62 : 1 (the funnel card's padding
          sits outside the split), while both fit; in a narrow pane the diversion panel moves below the funnel, once
          the two panels' minimum widths no longer fit side by side */}
      <div style={{ display:"flex", flexWrap:"wrap", gap:12, flexShrink:0 }}>
        <div style={{ ...card, flex:"1.62 1 0px", height:352, display:"flex", flexDirection:"column" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:4 }}>
            <span style={{ fontSize:13, fontWeight:600, color:T.text }}>Waste-management hierarchy</span>
            <span style={{ fontSize:TYPE.data, color:T.muted }}>by mass · select a tier to filter the register</span>
          </div>
          <div style={{ display:"flex", gap:12, flex:1, minHeight:0 }}>
            <div style={{ width:14, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"space-between", padding:"6px 0" }}>
              <span style={{ fontSize:TYPE.data, fontWeight:500, color:T.teal, letterSpacing:"0.08em", writingMode:"vertical-rl", transform:"rotate(180deg)" }}>MORE PREFERRED</span>
              <div style={{ flex:1, width:2, background:"linear-gradient(var(--teal-bd), var(--red-bd))", margin:"6px 0", borderRadius:1 }}/>
              <span style={{ fontSize:TYPE.data, fontWeight:500, color:T.red, letterSpacing:"0.08em", writingMode:"vertical-rl", transform:"rotate(180deg)" }}>LESS PREFERRED</span>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", justifyContent:"center", gap:8 }}>
              {WASTE_HIERARCHY.map(h => {
                const v = tierTotals[h.key];
                const w = Math.max(0.13, v / maxTier);
                const on = tierFilter.includes(h.key);
                const dim = tierFilter.length > 0 && !on;
                const pct = totalT ? Math.round((v / totalT) * 100) : 0;
                const n = tierCounts[h.key];
                return (
                  <div key={h.key} style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{ width:70, textAlign:"right", flexShrink:0 }}>
                      <span style={{ fontSize:11, fontWeight: on?700:500, color:h.color }}>{h.label}</span>
                    </div>
                    <div style={{ flex:1, display:"flex", justifyContent:"center" }}>
                      <button className="hit" onClick={e => pickTier(h.key, e.ctrlKey || e.metaKey)}
                        aria-label={h.label + " — " + fmtT(v) + ", " + n + " stream" + (n!==1?"s":"")}
                        title={on ? "Click to clear · ctrl-click to remove from selection" : "Click to filter · ctrl-click to add to selection"}
                        aria-pressed={on}
                        style={{ width:(w*100)+"%", height:40, background:h.solid, border:"none", borderRadius:7,
                          display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", padding:0,
                          opacity: dim?0.42:1,
                          boxShadow: on ? "0 0 0 2px "+T.surface+", 0 0 0 4px "+h.solid : "none",
                          transition:"box-shadow .15s, opacity .15s" }}>
                        <span style={{ fontSize:13, fontWeight:600, color:"var(--bar-ink)", fontVariantNumeric:"tabular-nums" }}>{fmtNb(v,1)}</span>
                      </button>
                    </div>
                    <div style={{ width:58, flexShrink:0 }}>
                      <div style={{ fontSize:12, fontWeight:600, color:h.color, fontVariantNumeric:"tabular-nums" }}>
                        {h.key === "Prevention" ? "avoided" : pct + "%"}
                      </div>
                      <div style={{ fontSize:TYPE.data, color:T.muted }}>{n} stream{n!==1?"s":""}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{ flex:"1 1 0px", height:352, display:"flex", flexDirection:"column", gap:12, minHeight:0 }}>
          <div style={{ ...card, display:"flex", alignItems:"center", gap:16, flexShrink:0 }}>
            <WasteDonut value={diversionRate} size={78}/>
            <div>
              <p style={{ ...lbl, marginBottom:2 }}>Diversion rate</p>
              <div style={{ fontSize:27, fontWeight:700, color:T.teal, fontVariantNumeric:"tabular-nums", lineHeight:1.1, marginTop:2 }}>{fmtNb(diversionRate,1)}%</div>
              <div style={{ fontSize:11, color:T.muted, marginTop:4, maxWidth:160, lineHeight:1.45 }}>{fmtT(divertedT)} kept from residual treatment of {fmtT(totalT)} logged.</div>
            </div>
          </div>
          <div style={{ ...card, flex:1, minHeight:0, display:"flex", flexDirection:"column", justifyContent:"space-between" }}>
            <p style={{ ...lbl, marginBottom:2 }}>Tier breakdown</p>
            {WASTE_HIERARCHY.map(h => {
              const v = tierTotals[h.key];
              const on = tierFilter.includes(h.key);
              return (
                <button key={h.key} className="hit" onClick={e => pickTier(h.key, e.ctrlKey || e.metaKey)} aria-pressed={on}
                  title={on ? "Click to clear · ctrl-click to remove from selection" : "Click to filter · ctrl-click to add to selection"}
                  style={{ display:"block", width:"100%", textAlign:"left", background:"transparent", border:"none", padding:"3px 0", cursor:"pointer" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:3 }}>
                    <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:11, fontWeight: on?600:500, color: on?h.color:T.muted }}>
                      <span style={{ width:7, height:7, borderRadius:4, background:h.solid }}/>{h.label}
                    </span>
                    <span style={{ fontSize:11, fontWeight:500, color:T.text, fontVariantNumeric:"tabular-nums" }}>{fmtT(v)}</span>
                  </div>
                  <div style={{ height:6, background:T.rowBd, borderRadius:3, overflow:"hidden" }}>
                    <div style={{ width:Math.max(2,(v/maxTier)*100)+"%", height:"100%", background:h.solid, borderRadius:3, opacity: tierFilter.length>0 && !on ? 0.42 : 1 }}/>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Register — owns the scroll; the funnel above never moves (W7 · W8) */}
      <div style={{ ...card, flex:1, minHeight:0, display:"flex", flexDirection:"column", overflow:"hidden", padding:0 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 14px",
          borderBottom:"1px solid "+T.border, flexShrink:0, gap:12, flexWrap:"wrap" }}>
          <div style={{ display:"flex", gap:12, alignItems:"center", flexWrap:"wrap" }}>
            <span style={{ fontSize:13, fontWeight:600, color:T.text }}>Waste register</span>
            {tierFilter.map(k => {
              const h = hier(k);
              return (
                <span key={k} style={{ display:"inline-flex", alignItems:"center", gap:7, fontSize:11, fontWeight:500,
                  padding:"3px 5px 3px 9px", borderRadius:20, background:h.bg, border:"1px solid "+h.bd, color:h.color }}>
                  <span style={{ width:6, height:6, borderRadius:3, background:h.solid }}/>{h.label}
                  <button className="hit" onClick={() => setTierFilter(f => f.filter(x => x !== k))} aria-label={"Remove "+h.label+" filter"}
                    style={{ background:"transparent", border:"none", cursor:"pointer", color:h.color, fontSize:12, lineHeight:1, padding:"0 3px" }}>×</button>
                </span>
              );
            })}
            {tierFilter.length > 1 && (
              <button className="hit" onClick={() => setTierFilter([])}
                style={{ fontSize:11, color:T.muted, background:"transparent", border:"none", cursor:"pointer", textDecoration:"underline", padding:"2px 2px" }}>
                Clear all
              </button>
            )}
            <div style={{ width:1, height:18, background:T.border }}/>
            <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
              {["All", ...WASTE_CLASSES].map(f => (
                <button key={f} className="hit" onClick={() => setClsFilter(f)} style={chipBtn(clsFilter===f)}>{f}</button>
              ))}
            </div>
          </div>
          <span style={{ fontSize:11, color:T.muted }}>{visible.length} of {logged.length} streams · {fmtT(visibleTonnes)}</span>
        </div>

        <div style={{ flex:1, minHeight:0, overflow:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr>
                {["Ref","Waste stream","EWC","Class","Hierarchy","Phase","Context","Qty","Disposal route","Status",""].map((h,i) => (
                  <th key={h||"actions"} style={{ ...th, textAlign: i===7?"right":"left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(r => {
                const h = hier(r.treatment);
                const tone = wasteClassTone[r.cls] || wasteClassTone["Non-hazardous"];
                const st = statusTone[r.status] || statusTone.Active;
                const tot = rowTotal(r);
                // Tighter padding for cells now hosting an inline control — the
                // control's own internal padding does the rest.
                const tdi = { ...td, padding:"2px 3px" };
                return (
                  <tr key={r.id}
                    style={{ boxShadow:"inset 3px 0 0 "+tone.bd }}
                    onMouseEnter={e => e.currentTarget.style.background=T.surface2}
                    onMouseLeave={e => e.currentTarget.style.background="transparent"}>
                    <td style={td}><span style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, color:T.teal, letterSpacing:"0.02em" }}>{r.ref || "—"}</span></td>
                    <td style={tdi}>
                      {/* Standard (isStd) streams keep their name locked — same
                          protection as the drawer — so the seed catalogue can't
                          be silently renamed away from its EWC identity. */}
                      {r.isStd
                        ? <span style={{ fontWeight:500, color:T.text, padding:"0 4px" }}>{r.product || <span style={{ color:T.muted, fontStyle:"italic" }}>Unnamed stream</span>}</span>
                        : <WasteInlineText value={r.product} placeholder="Unnamed stream" onChange={v => updateRow(r.id, { product:v })}/>}
                    </td>
                    <td style={tdi}>
                      <WasteInlineText mono tint={T.muted} value={r.ewc} placeholder="—" onChange={v => updateRow(r.id, { ewc:v })}/>
                    </td>
                    <td style={tdi}>
                      <WasteInlineChipSelect ariaLabel="Hazard classification" value={r.cls}
                        options={WASTE_CLASSES.map(c => ({ value:c, label:c }))}
                        onChange={v => updateRow(r.id, { cls:v })}
                        chip={r.cls
                          ? <span style={{ fontSize:TYPE.data, padding:"2px 7px", borderRadius:3, background:tone.bg, color:tone.c, border:"1px solid "+tone.bd }}>
                              {r.cls==="Non-hazardous" ? "NON-HAZ" : r.cls}
                            </span>
                          : <span style={{ color:T.faint }}>—</span>}/>
                    </td>
                    <td style={tdi}>
                      <WasteInlineChipSelect ariaLabel="Waste hierarchy tier" value={r.treatment}
                        options={WASTE_HIERARCHY.map(t => ({ value:t.key, label:t.label }))}
                        onChange={v => updateRow(r.id, { treatment:v })}
                        chip={h
                          ? <span style={{ fontSize:TYPE.data, fontWeight:600, padding:"2px 7px", borderRadius:3, background:h.bg, color:h.color, border:"1px solid "+h.bd, whiteSpace:"nowrap" }}>{h.label}</span>
                          : <span style={{ color:T.faint }}>—</span>}/>
                    </td>
                    <td style={tdi}>
                      <WasteInlineChipSelect ariaLabel="EPCIC phase" value={r.phase}
                        options={PHASES.map(p => ({ value:p, label:p }))}
                        onChange={v => updateRow(r.id, { phase:v })}
                        chip={<span style={{ color: r.phase?T.muted:T.faint, whiteSpace:"nowrap" }}>{r.phase || "—"}</span>}/>
                    </td>
                    <td style={tdi}>
                      <WasteInlineChipSelect ariaLabel="Project context" value={r.domain}
                        options={WASTE_DOMAINS.map(d => ({ value:d, label:d }))}
                        onChange={v => updateRow(r.id, { domain:v })}
                        chip={<span style={{ color: r.domain?T.muted:T.faint }}>{r.domain || "—"}</span>}/>
                    </td>
                    <td style={{ ...td, textAlign:"right", fontVariantNumeric:"tabular-nums", fontWeight:500, whiteSpace:"nowrap", color:T.text }}>
                      {tot ? fmtNb(tot,2)+" "+r.unit : <span style={{ color:T.faint, fontWeight:400 }}>—</span>}
                    </td>
                    <td style={tdi}>
                      <WasteInlineText tint={T.muted} value={r.route} placeholder="—" onChange={v => updateRow(r.id, { route:v })}/>
                    </td>
                    <td style={tdi}>
                      <WasteInlineChipSelect ariaLabel="Status" value={r.status||"Active"}
                        options={WASTE_STATUSES.map(s => ({ value:s, label:s }))}
                        onChange={v => updateRow(r.id, { status:v })}
                        chip={<span style={{ fontSize:TYPE.data, fontWeight:600, padding:"2px 7px", borderRadius:3, background:st.bg, color:st.c, border:"1px solid "+st.bd, whiteSpace:"nowrap" }}>{(r.status||"Active").toUpperCase()}</span>}/>
                    </td>
                    <td style={{ ...td, textAlign:"right", whiteSpace:"nowrap" }}>
                      {/* Cells above are quick-edit for the scalar fields; this
                          button opens the full record for quantity-by-phase,
                          hazard compliance (carrier, consignment note), reduction
                          methods and notes, and — for custom streams — delete.
                          Always-visible keyboard path (Band 4 C2 — the same fix
                          already applied to this exact table once before). */}
                      <button className="hit" onClick={() => setEditId(r.id)}
                        aria-label={"Open full record for " + (r.product || r.ref || "waste stream")}
                        style={{ fontSize:11, color:T.teal, background:"transparent", border:"none",
                          padding:"4px 6px", cursor:"pointer", fontFamily:T.sans }}>›</button>
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr><td colSpan={11} style={{ padding:"34px 14px", textAlign:"center" }}>
                  <div style={{ fontSize:12, fontWeight:500, color:T.text }}>No streams match this filter</div>
                  <div style={{ fontSize:11, color:T.muted, marginTop:3 }}>Clear the tier or class filter to see the full register.</div>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Full record drawer (W6) ── */}
      {editing && (
        <div onClick={() => setEditId(null)}
          style={{ position:"fixed", inset:0, background:"rgba(15,23,42,0.55)", zIndex:1000,
            display:"flex", alignItems:"flex-start", justifyContent:"center", padding:"4vh 16px", overflowY:"auto" }}>
          <div onClick={e => e.stopPropagation()}
            ref={dialogRef} tabIndex={-1}
            role="dialog" aria-modal="true"
            aria-label={editing.isStd ? "Edit waste stream" : "Custom waste stream"}
            style={{ background:T.bg, borderRadius:12, width:"100%", maxWidth:640,
              boxShadow:"var(--shadow-menu)", overflow:"hidden", outline:"none" }}>
            <div style={{ padding:"14px 18px", borderBottom:"1px solid "+T.border, display:"flex", alignItems:"center", justifyContent:"space-between", background:T.surface }}>
              <h3 style={{ margin:0, fontSize:14, fontWeight:700, color:T.text }}>
                {editing.ref ? editing.ref + " · " : ""}{editing.isStd ? "Edit waste stream" : "Custom waste stream"}
              </h3>
              <button className="hit" onClick={() => setEditId(null)} aria-label="Close"
                style={{ fontSize:18, lineHeight:1, padding:"2px 8px", borderRadius:6, border:"none", background:"transparent", color:T.muted, cursor:"pointer" }}>×</button>
            </div>

            <div style={{ padding:"18px", display:"flex", flexDirection:"column", gap:18, maxHeight:"72vh", overflowY:"auto" }}>
              {/* 1 · Identification */}
              <WasteFormSection n="1" title="Identification">
                <div>
                  <label style={lbl}>Waste stream</label>
                  {editing.isStd
                    ? <div style={{ ...iw, background:T.surface2, color:T.muted }}>{editing.product}</div>
                    : <CatalogueCombo idBase="wcat-drawer" value={editing.product||""}
                        placeholder="Type a few cues — e.g. solvent, oily, 14 06…"
                        onText={v => updateRow(editId, { product:v })}
                        onPick={e => updateRow(editId, { product:e.name, ewc:e.ewc, cls:e.cls, treatment: editing.treatment || e.tier })}/>}
                </div>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
                  <div>
                    <label style={lbl}>EWC code</label>
                    <input value={editing.ewc||""} onChange={e => updateRow(editId, { ewc:e.target.value })}
                      placeholder="e.g. 12 01 17 or 14 06 03*"
                      style={{ ...iw, letterSpacing:"0.04em", fontVariantNumeric:"tabular-nums" }}/>
                  </div>
                  <div>
                    <label style={lbl}>Register reference</label>
                    <div style={{ ...iw, background:T.surface2, color:T.muted, fontFamily:T.mono }}>{editing.ref || "—"}</div>
                  </div>
                </div>
                <div>
                  <label style={lbl}>Hazard classification</label>
                  <div style={{ display:"flex", gap:6 }}>
                    {WASTE_CLASSES.map(c => {
                      const on = editing.cls === c;
                      const tone = wasteClassTone[c];
                      return (
                        <button key={c} onClick={() => updateRow(editId, { cls:c })}
                          style={{ flex:1, padding:"8px 6px", fontSize:11, fontWeight:500, borderRadius:6, cursor:"pointer",
                            fontFamily:T.sans, border:"1px solid "+(on?tone.bd:T.border),
                            background: on?tone.bg:"transparent", color: on?tone.c:T.muted }}>{c}</button>
                      );
                    })}
                  </div>
                  {/\*/.test(editing.ewc||"") && editing.cls !== "Hazardous" && (
                    <p style={{ margin:"6px 0 0", fontSize:11, color:T.red }}>
                      EWC carries a hazardous entry (*) — classification should be Hazardous and a consignment note is required.
                    </p>
                  )}
                </div>
              </WasteFormSection>

              {/* 2 · Origin */}
              <WasteFormSection n="2" title="Origin">
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
                  <div>
                    <label style={lbl}>Waste fraction</label>
                    {editing.isStd
                      ? <div style={{ ...iw, background:T.surface2, color:T.muted }}>{editing.fraction}</div>
                      : <select value={editing.fraction||""} onChange={e=>updateRow(editId,{fraction:e.target.value})} style={iw}>
                          <option value="">Select…</option>
                          {WASTE_FRACTIONS.map(f=> <option key={f.fraction} value={f.fraction}>{f.fraction}</option>)}
                          <option value="Other">Other</option>
                        </select>}
                  </div>
                  <div>
                    <label style={lbl}>EPCIC phase</label>
                    <select value={editing.phase||""} onChange={e=>updateRow(editId,{phase:e.target.value})} style={iw}>
                      <option value="">Select…</option>
                      {PHASES.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Project context</label>
                    <select value={editing.domain||""} onChange={e=>updateRow(editId,{domain:e.target.value})} style={iw}>
                      <option value="">Select…</option>
                      {WASTE_DOMAINS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>Status</label>
                    <select value={editing.status||"Active"} onChange={e=>updateRow(editId,{status:e.target.value})} style={iw}>
                      {WASTE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              </WasteFormSection>

              {/* 3 · Quantity — the three phase buckets, unchanged */}
              <WasteFormSection n="3" title="Quantity">
                <div>
                  <label style={lbl}>Estimated quantity by phase</label>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr auto", gap:8, alignItems:"end" }}>
                    {[["construction","Construction /\nInstallation"],["startup","Start-up /\nShut-down"],["operation","Normal\nOperation"]].map(([f,l])=>(
                      <div key={f}>
                        <div style={{ fontSize:TYPE.data, color:T.muted, marginBottom:4, lineHeight:1.3, whiteSpace:"pre-line", minHeight:24 }}>{l}</div>
                        <input type="number" min="0" value={editing[f]||""} placeholder="0"
                          onChange={e=>updateRow(editId,{[f]:e.target.value})} style={{...iw, textAlign:"center"}}/>
                      </div>
                    ))}
                    <div>
                      <div style={{ fontSize:TYPE.data, color:T.muted, marginBottom:4, minHeight:24 }}>Unit</div>
                      <select value={editing.unit||"kg"} onChange={e=>updateRow(editId,{unit:e.target.value})} style={{...iw, width:78}}>
                        {WASTE_UNITS.map(u=> <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>
                  {!WASTE_MASS_UNITS.includes(editing.unit||"kg") && rowTotal(editing) > 0 && (
                    <p style={{ margin:"6px 0 0", fontSize:11, color:T.amber }}>
                      {editing.unit} cannot be summed into tonnes — this stream is excluded from the tonnage totals and disclosed on the KPI card.
                    </p>
                  )}
                </div>
              </WasteFormSection>

              {/* 4 · Management */}
              <WasteFormSection n="4" title="Management">
                <div>
                  <label style={lbl}>Treatment route (waste hierarchy)</label>
                  <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                    {WASTE_HIERARCHY.map(h=>(
                      <button key={h.key} onClick={()=>updateRow(editId,{treatment: editing.treatment===h.key?"":h.key})}
                        style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 10px", borderRadius:6, cursor:"pointer", textAlign:"left",
                          border:"1px solid "+(editing.treatment===h.key?h.bd:T.border),
                          background: editing.treatment===h.key?h.bg:"transparent", fontFamily:T.sans }}>
                        <span style={{ width:20, height:20, borderRadius:4, background:h.bg, border:"1px solid "+h.bd, color:h.color, fontSize:TYPE.data, fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{h.rank}</span>
                        <span style={{ fontSize:12, fontWeight:600, color: editing.treatment===h.key?h.color:T.text, width:120, flexShrink:0 }}>{h.label}</span>
                        <span style={{ fontSize:TYPE.data, color:T.muted }}>{h.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label style={lbl}>Reduction methods applied ({(editing.methods||[]).length} selected)</label>
                  <div style={{ border:"1px solid "+T.border, borderRadius:6, maxHeight:170, overflowY:"auto" }}>
                    {WASTE_PHILOSOPHY.map((m,i)=>{
                      const sel = (editing.methods||[]).includes(i);
                      return (
                        <label key={i} style={{ display:"flex", gap:9, padding:"7px 10px", cursor:"pointer", alignItems:"flex-start",
                          borderBottom: i<WASTE_PHILOSOPHY.length-1?"1px solid "+T.rowBd:"none",
                          background: sel?T.tealBg:"transparent" }}>
                          <input type="checkbox" checked={sel}
                            onChange={()=>{
                              const cur = editing.methods||[];
                              updateRow(editId,{ methods: sel ? cur.filter(x=>x!==i) : [...cur,i] });
                            }}
                            style={{ width:16, height:16, flexShrink:0, margin:"1px 0 0", padding:0, accentColor:T.teal }}/>
                          <span style={{ fontSize:11, color: sel?T.text:T.muted, lineHeight:1.45 }}>{m}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </WasteFormSection>

              {/* 5 · Compliance */}
              <WasteFormSection n="5" title="Compliance">
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
                  <div>
                    <label style={lbl}>Registered carrier</label>
                    <input value={editing.carrier||""} onChange={e=>updateRow(editId,{carrier:e.target.value})}
                      placeholder="Carrier name + licence" style={iw}/>
                  </div>
                  <div>
                    <label style={lbl}>Consignment note ref</label>
                    <input value={editing.consign||""} onChange={e=>updateRow(editId,{consign:e.target.value})}
                      placeholder="CN-26-000" style={iw}/>
                  </div>
                </div>
                <div>
                  <label style={lbl}>Notes / handling requirements</label>
                  <textarea value={editing.measures||""} onChange={e=>updateRow(editId,{measures:e.target.value})}
                    rows={2} placeholder="Disposal route, contractor, special handling…" style={{...iw, resize:"vertical", lineHeight:1.5}}/>
                </div>
              </WasteFormSection>
            </div>

            <div style={{ padding:"12px 18px", borderTop:"1px solid "+T.border, display:"flex", justifyContent:"space-between", alignItems:"center", background:T.surface }}>
              {!editing.isStd
                ? (armedDel === editId
                    ? <span style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <span style={{ fontFamily:T.mono, fontSize:11, color:T.red }}>Are you sure?</span>
                        <Btn variant="danger" onClick={()=>{ armDel(null); delStream(editId); }}>Yes, delete</Btn>
                        <Btn onClick={()=>armDel(null)}>Cancel</Btn>
                      </span>
                    : <Btn variant="danger" onClick={()=>armDel(editId)}>Delete stream</Btn>)
                : <span/>}
              <Btn variant="primary" onClick={()=>{ if (notify) notify((editing.ref||"Stream") + " saved"); setEditId(null); }}>Done</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Diversion donut for the hierarchy and board views.
function WasteDonut({ value, size = 78, stroke = 9, showLabel = true }) {
  const r = (size - stroke - 3) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <svg width={size} height={size} style={{ flexShrink:0 }} role="img"
      aria-label={"Diversion rate " + pct + " percent"}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.rowBd} strokeWidth={stroke}/>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.teal} strokeWidth={stroke}
        strokeDasharray={c} strokeDashoffset={c * (1 - pct/100)}
        transform={"rotate(-90 " + (size/2) + " " + (size/2) + ")"}
        style={{ strokeLinecap:"round", transition:"stroke-dashoffset .35s ease" }}/>
      {showLabel && (
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central"
          style={{ fontSize:16, fontWeight:600, fill:T.teal }}>{Math.round(pct)}%</text>
      )}
    </svg>
  );
}

// Numbered section header for the waste record form (W6).
function WasteFormSection({ n, title, children }) {
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:11 }}>
        <span style={{ width:18, height:18, borderRadius:9, background:T.tealBg, color:T.teal,
          fontSize:TYPE.data, fontWeight:600, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{n}</span>
        <span style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, letterSpacing:"0.08em", textTransform:"uppercase" }}>{title}</span>
        <span style={{ flex:1, height:1, background:T.rowBd }}/>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>{children}</div>
    </div>
  );
}

// ── BAT evaluation data (GL0300 mini-BAT checklist) ────────────────────────────
// Shipped, global checklist definition — the assessment STATE (verdict, ref,
// action, owner, target) is per-project, stored on project.batAssessments, and
// never mutates this array. "Have the following measures been considered?"
// lead-in rows own lettered sub-points; they're marked as group headers below,
// not directly assessable rows, matching the source checklist's own structure.
const BAT_TOPICS = [
 { id:"1", title:"Energy Management", scope:"Both", items:[
  { id:"1.1", scope:"Both", bat:false, lead:"Have a power and heat requirement analysis been performed comprising the process and utility systems over the lifetime of the production facility?" },
  { id:"1.2", scope:"Both", bat:false, lead:"Is there consideration for optimum number, size and design of turbines?" },
  { id:"1.3", scope:"Both", bat:false, lead:"Have the following measures been considered for minimizing energy demand (when relevant)?" },
  { id:"1.3a", scope:"Both", bat:true, lead:"well design to minimize water cut and minimize pressure loss" },
  { id:"1.3b", scope:"Both", bat:true, lead:"maximized operating pressure in first stage separator" },
  { id:"1.3c", scope:"Both", bat:true, lead:"partly separate process trains for high and low pressure wells" },
  { id:"1.3d", scope:"Both", bat:true, lead:"use of turbo-expanders (to utilize well pressure)" },
  { id:"1.3e", scope:"Both", bat:true, lead:"correct sizing of power demanding equipment to achieve maximum efficiency" },
  { id:"1.3f", scope:"Both", bat:true, lead:"use of variable speed drives on larger equipment with variable loads" },
  { id:"1.3g", scope:"Both", bat:true, lead:"Direct turbine drive or electric drive on large compressors (including consideration of future electrification)" },
  { id:"1.3h", scope:"Both", bat:true, lead:"waste heat recovery /process integration to minimize the need for fired heaters or electrical heaters" },
  { id:"1.3i", scope:"Both", bat:true, lead:"Use of flow improvers for oil export pipelines" },
  { id:"1.3j", scope:"Both", bat:true, lead:"Energy use monitoring and control systems to allow optimum operation and tuning." },
  { id:"1.3k", scope:"Both", bat:true, lead:"optimal sizing of long export pipelines for oil and gas to reduce pressure loss" },
  { id:"1.3l", scope:"Both", bat:true, lead:"Boiler design to optimize use of heat integration (including utilization of heat from boiler flue stack) and minimize use of direct fired steam generation" },
  { id:"1.3m", scope:"Both", bat:false, lead:"Electrical submersible pumps (ESP) compared to gas-lift" },
  { id:"1.3n", scope:"Both", bat:false, lead:"Multiphase pumping compared to gas-lift" },
  { id:"1.3o", scope:"Offshore", bat:false, lead:"Subsea or downhole separation" },
  { id:"1.3p", scope:"Offshore", bat:false, lead:"Subsea (gas) compression or subsea (oil) pumping" },
  { id:"1.4", scope:"Both", bat:false, lead:"In order to increase the efficiency of energy production, have the following measures been considered:" },
  { id:"1.4a", scope:"Both", bat:false, lead:"Gas turbine cycle enhancement, e.g. combined cycle", xref:"scope 2 system optimisation" },
  { id:"1.4b", scope:"Onshore", bat:false, lead:"Have different sources for power supply (including cogeneration) been evaluated?", xref:"Scope 2 alternative resources" },
  { id:"1.4c", scope:"Offshore", bat:false, lead:"Integrated or shared power generation with other installations, as well as the possibility of power supply from shore.", xref:"Scope 2 alternative resources" },
  { id:"1.5", scope:"Both", bat:false, lead:"Has the steam distribution network been optimized for recirculation of steam to the boiler?", xref:"Scope 2 optimization" },
  { id:"1.6", scope:"Both", bat:false, lead:"Have all hot vessels in cold climates been thoroughly insulated to reduce heat loss?", xref:"Scope 2 - design optimisation" },
  { id:"1.7", scope:"Both", bat:false, lead:"Have alternative process equipment and processes been considered?", xref:"Scope 2 - system component optimisation" },
 ]},
 { id:"2", title:"CO2 management", scope:"Onshore", items:[
  { id:"2.1", scope:"Onshore", bat:false, lead:"Has the need for Carbon Capture and Storage (CCS) been considered" },
 ]},
 { id:"3", title:"NOx control on engines/turbines ( / boilers)", scope:"Both", items:[
  { id:"3.1", scope:"Both", bat:false, lead:"For larger engines (> 1MW) that will normally be in operation (not stand-by or emergency use), NOx reducing measures should be considered such as:" },
  { id:"3.1a", scope:"Both", bat:true, lead:"selection of engine design with a low NOx emission rate" },
  { id:"3.1b", scope:"Both", bat:true, lead:"use of gas fuel (if available)" },
  { id:"3.1c", scope:"Both", bat:false, lead:"selective catalytic reduction or similar?" },
  { id:"3.2", scope:"Both", bat:true, lead:"selection of boiler burners with low NOx emissions rate" },
 ]},
 { id:"4", title:"Flaring and venting", scope:"Both", items:[
  { id:"4.1", scope:"Both", bat:false, lead:"The following elements should be evaluated:" },
  { id:"4.1a", scope:"Both", bat:true, lead:"flare gas recovery systems (recycling of gas from high /low pressure relief systems during normal operation)" },
  { id:"4.1b", scope:"Both", bat:true, lead:"planning of start-up activities to reduce flaring;" },
  { id:"4.1c", scope:"Both", bat:true, lead:"recovery of hydrocarbon gas used as blanket gas" },
  { id:"4.1d", scope:"Both", bat:true, lead:"avoid use of cold vent (venting of unburned gas)" },
 ]},
 { id:"5", title:"Oil storage and loading", scope:"Both", items:[
  { id:"5.1", scope:"Both", bat:true, lead:"Have the oil storage and loading systems (offshore and/or onshore) been designed to minimize emissions of methane and NMVOC?" },
  { id:"5.3", scope:"Both", bat:false, lead:"The following measures should be considered, but not be limited to:" },
  { id:"5.3a", scope:"Both", bat:true, lead:"sequential loading/unloading of oil" },
  { id:"5.3b", scope:"Both", bat:true, lead:"optimized geometry of tanks with respect to evaporation of hydrocarbons" },
  { id:"5.3c", scope:"Both", bat:true, lead:"loading/discharge rate with respect to evaporation" },
  { id:"5.3d", scope:"Offshore", bat:true, lead:"use of hydrocarbon gas as blanket gas in floating storage tanks, with recovery" },
  { id:"5.3e", scope:"Both", bat:true, lead:"installation of a VOC recovery plant to return NMVOC to crude oil (different technologies available)." },
  { id:"5.3f", scope:"Both", bat:true, lead:"installation of a VOC recovery plant to condense NMVOC and use condensed liquid as fuel (different technologies available)." },
  { id:"5.3g", scope:"Both", bat:true, lead:"incineration of VOC during loading operations (different technologies available)." },
  { id:"5.4", scope:"Both", bat:true, lead:"Is design optimized for Reid vapour pressure and True Vapour Pressure and temperature of the oil, in order to minimize emissions of methane and NMVOC?" },
 ]},
 { id:"6", title:"Fugitive emissions and cold vents", scope:"Both", items:[
  { id:"6.1", scope:"Both", bat:false,
    lead:"The process system should be designed to minimize emissions to air of hydrocarbon gas from different sections of the system. The gas should be either contained or routed back to the process system, if the pressure level and safety considerations allow this. This is considered BAT. This applies, but is not limited to",
    bullets:["gas from seal oil traps","gas from sampling points","purge gas and leak gas","gas from start up of the fuel gas system","gas from compressor seals","gas from produced water"] },
  { id:"6.2", scope:"Both", bat:false,
    lead:"Emissions of hydrocarbon gas to the air, including glycol and BTEX, from stripping processes should be minimized. This is considered BAT. This can be done e.g. by use of:",
    bullets:["systems that do not require stripping gas (e.g. trace water extraction process)","systems using low glycol concentrations","glycol recycle systems","systems that recover hydrocarbon stripping gas","systems based on vacuum deaeration systems using inert gas"] },
 ]},
 { id:"7", title:"Well testing/well clean-up", scope:"Both", items:[
  { id:"7.1", scope:"Offshore", bat:false, lead:"For testing on a mobile rig, have at least the following options been evaluated?" },
  { id:"7.1a", scope:"Offshore", bat:false, lead:"downhole testing and separation" },
  { id:"7.1b", scope:"Offshore", bat:false, lead:"injection of the well fluid at location or at a nearby field, when test separators are designed to handle well stream from testing for this option" },
  { id:"7.1c", scope:"Both", bat:false, lead:"use of facilities with possibility to collect the oil produced during testing." },
 ]},
 { id:"8", title:"Produced water", scope:"Both", items:[
  { id:"8.1", scope:"Both", bat:false, lead:"The order of priority for produced water management is:",
    bullets:["BAT: Minimisation of water production","Re-injection to reservoir to maintain pressure","Injection to other geological formations","Treatment (cleaning) and discharge to sea / surface waters for onshore","Treatment (cleaning) and discharge to lined evaporation pond (onshore)"],
    tail:"Points 2-5 have to be evaluated for each project to conclude on which is BAT." },
 ]},
 { id:"9", title:"Drain system", scope:"Both", items:[
  { id:"9.1", scope:"Both", bat:false, lead:"Have the number of (treatment) stages for water from the open drain system been evaluated?" },
  { id:"9.2", scope:"Offshore", bat:false, lead:"Has injection of contaminated drainage been considered especially drainage from the drilling area, which may be injected together with contaminated cuttings" },
  { id:"9.3", scope:"Offshore", bat:false, lead:"Has the deck drainage system been sized to accommodate above average rainfall events for location?" },
  { id:"9.4", scope:"Offshore", bat:false, lead:"Has the handling of drilling effluents been separated from the deck drainage system?" },
  { id:"9.5", scope:"Onshore", bat:false, lead:"Has handling of contaminated drainage been considered" },
 ]},
 { id:"10", title:"Displacement water", scope:"Both", items:[
  { id:"10.1", scope:"Both", bat:false, lead:"Has treatment of displacement water been evaluated?" },
  { id:"10.2", scope:"Both", bat:false, lead:"Has the need for separate treatment of the emulsion/slop phase near the water/oil contact been evaluated?" },
 ]},
 { id:"11", title:"Discharges from drilling and well operations", scope:"Both", items:[
  { id:"11.1", scope:"Onshore", bat:false, lead:"Is safe well and well pad design developed to avoid leakage and contamination to aquifers, soils and watercourses?" },
  { id:"11.2", scope:"Both", bat:true, lead:"Minimization of drilling waste, and/or discharge of drilling waste to sea" },
  { id:"11.3", scope:"Both", bat:false, lead:"Have the following technologies been evaluated?",
    bullets:["slim hole drilling","branched drilling","batch drilling","injection of drill cuttings and used drilling mud","injection of cementing chemicals (excess mix-water)","injection of completion chemicals","injection of slop- and drainage water","BAT: reuse of drilling mud","BAT: heavy metal free pipe dope"] },
  { id:"11.4", scope:"Both", bat:true, lead:"Mud and cuttings handling systems designed to minimize the risk of spills." },
  { id:"11.5", scope:"Both", bat:true, lead:"Discharges from cementing is minimized." },
 ]},
 { id:"12", title:"Produced sand", scope:"Both", items:[
  { id:"12.1", scope:"Offshore", bat:false, lead:"Have disposal options for produced sand been considered:",
    bullets:["injection into a subsea geological structure","cleaning and discharge to sea","shipment ashore for treatment and disposal"] },
  { id:"12.2", scope:"Onshore", bat:false, lead:"Have the following options for produced sand been considered?",
    bullets:["re-injection into a geological structure","export for treatment and disposal"] },
 ]},
 { id:"13", title:"Chemical and materials", scope:"Both", items:[
  { id:"13.1", scope:"Both", bat:true, lead:"Choice of materials not requiring corrosion inhibitor" },
  { id:"13.2", scope:"Both", bat:true, lead:"Material selection to limit the use of chemicals." },
  { id:"13.3", scope:"Both", bat:true, lead:"System designed with heat tracing to limit use of chemicals." },
  { id:"13.4", scope:"Both", bat:true, lead:"Direct Electrical heating (DEH)" },
  { id:"13.5", scope:"Both", bat:true, lead:"Use of environmental friendly chemicals" },
 ]},
 { id:"14", title:"Cooling water", scope:"Both", items:[
  { id:"14.1", scope:"Both", bat:true, lead:"intake of cooling water (depth) optimized with respect to minimize the need for use of chemicals to prevent marine fouling, i.e. growth of algae, mussels, etc?" },
 ]},
 { id:"15", title:"Waste", scope:"Both", items:[
  { id:"15.1", scope:"Both", bat:true, lead:"minimize waste through the design and the choice of materials and chemicals?" },
  { id:"15.2", scope:"Both", bat:false, lead:"Has equipment and facility maintenance been addressed with regard to generation, containment and storage, and handling of waste materials?" },
  { id:"15.3", scope:"Offshore", bat:true, lead:"Discharge of slop water to sea." },
  { id:"15.4", scope:"Onshore", bat:false, lead:"Have measures been implemented to avoid soil and groundwater contamination?" },
 ]},
 { id:"16", title:"Decommissioning", scope:"Both", items:[
  { id:"16.1", scope:"Both", bat:false, lead:"Has decommissioning been considered in design for reuse, recycling or final disposal (on land)?", xref:"add to Scope 3" },
  { id:"16.2", scope:"Both", bat:true, lead:"Design for easy decommissioning.", xref:"add to Scope 3" },
 ]},
 { id:"17", title:"Subsea installations", scope:"Offshore", items:[
  { id:"17.1", scope:"Offshore", bat:false, lead:"Has a system for leak detection been included in design?", xref:"add to 7" },
  { id:"17.2", scope:"Offshore", bat:false, lead:"Has the environmental impact of the subsea installation(s) been considered", xref:"add to 5 marine /fwater ecosys - seabed contamination" },
 ]},
 { id:"18", title:"Water resources", scope:"Onshore", items:[
  { id:"18.1", scope:"Both", bat:false, lead:"Has a water management plan been developed?" },
  { id:"18.2", scope:"Both", bat:false, lead:"Has the use of water been minimized? Has a net environmental effect assessment been conducted on potential water sources?" },
  { id:"18.3", scope:"Both", bat:false, lead:"Have sufficient sample points been included to enable monitoring of relevant emissions to air and liquid effluents during the operation phase?" },
  { id:"18.4", scope:"Both", bat:true, lead:"Boiler and interface system design to minimize use of water." },
 ]},
 { id:"19", title:"Land use", scope:"Onshore", items:[
  { id:"19.1", scope:"Onshore", bat:false, lead:"Have location of wells, facilities, pipelines and infrastructure been based on an environmental impact assessment?", xref:"add to 5. Habitat / Ecological survey (desk study/walk over)" },
  { id:"19.2", scope:"Onshore", bat:false, lead:"Have the facilities been designed and constructed to minimise land impacts?", xref:"add to 5. Habitat / Ecological survey (desk study/walk over)" },
  { id:"19.3", scope:"Onshore", bat:false, lead:"Is fragmentation of landscape avoided?", xref:"add to 5. Ecological connectivity" },
  { id:"19.4", scope:"Onshore", bat:false, lead:"Choose BAT construction techniques (e.g. soil cementing) to reduce disturbance.", xref:"add to Scope 2 alternative resources - construction techniques" },
  { id:"19.5", scope:"Onshore", bat:false, lead:"Has habitat of key wildlife crossing been avoided where possible, or has it otherwise been ensured that an environmental specialist (aquatic) observes construction of the crossing.", xref:"add to 5 ecological connectivity" },
  { id:"19.6", scope:"Onshore", bat:false, lead:"Has habitat of key wildlife species been avoided?", xref:"add to 5 protected habitat" },
  { id:"19.7", scope:"Onshore", bat:false, lead:"Has constructing in sensitive soils been avoided?", xref:"add to 5 protected habitat" },
  { id:"19.8", scope:"Onshore", bat:false, lead:"Have integrated corridors (road, pipeline, powerline) been used?", xref:"add to Scope 2 layout location optimisation" },
  { id:"19.9", scope:"Onshore", bat:false, lead:"Have existing clearings been used?", xref:"add to Scope 2 layout location optimisation" },
  { id:"19.10", scope:"Onshore", bat:false, lead:"Have road alternatives been considered? (e.g. in some instances we can make remote stations in favour of roads).", xref:"add to scope 2 alternative resources" },
 ]},
 { id:"20", title:"Noise", scope:"Onshore", items:[
  { id:"20.1", scope:"Onshore", bat:false, lead:"Is the plant designed to minimize noise emissions?", xref:"add to 5 - noise" },
 ]},
 { id:"21", title:"Biodiversity", scope:"Onshore", items:[
  { id:"21.1", scope:"Onshore", bat:true, lead:"Site planning and facility design to minimize impacts to biodiversity e.g. from World Bank/IFC Guidelines and Performance Standards" },
  { id:"21.2", scope:"Onshore", bat:false, lead:"Has terrestrial and aquatic ecosystem impacts mitigation been evaluated?", xref:"add to 5 marine and fresh water ecosystem" },
  { id:"21.3", scope:"Onshore", bat:true, lead:"Biodiversity conservation planning and offsets." },
 ]},
];
// Lead-in rows own lettered sub-points; mark as group headers, not assessable rows.
for (const t of BAT_TOPICS) for (const i of t.items) {
  i.group = t.items.some(j => j.id !== i.id && j.id.startsWith(i.id) && /[a-z]$/.test(j.id));
}

const BAT_STATUS = {
  G:  { key:"G",  label:"Compliant",    short:"Compliant / BAT applied", bg:T.greenBg,  bd:T.greenBd, tx:T.green },
  Y:  { key:"Y",  label:"Partial",      short:"Partial · in progress",   bg:T.amberBg,  bd:T.amberBd, tx:T.amber },
  R:  { key:"R",  label:"Gap",          short:"Not compliant · gap",     bg:T.redBg,    bd:T.redBd,   tx:T.red },
  NA: { key:"NA", label:"N/A",          short:"Out of scope",            bg:T.slateBg,  bd:T.slateBd, tx:T.slate },
  "": { key:"",   label:"Not assessed", short:"Not assessed",            bg:T.surface2, bd:T.border,  tx:T.muted },
};

// Project type -> BAT scope. Unrecognised/unset type shows everything (no false hides).
function batProjectScope(project) {
  const type = (project.type || "").toLowerCase();
  if (type.includes("offshore")) return "Offshore";
  if (type.includes("onshore") || type.includes("industrial")) return "Onshore";
  return "Both";
}
const batInScope = (item, scope) => scope === "Both" || item.scope === "Both" || item.scope === scope;
const batParentOf = id => (/^([\d.]+?)[a-z]$/.exec(id) || [])[1];
const batEvid = it => (it.bat ? "Technique selection record or design basis"
  : /plan|procedure|system/i.test(it.lead) ? "Procedure / management-system document"
  : "Study, report or calculation reference");

function batSweepBlocks(items, scope) {
  const out = [], childOf = {};
  for (const i of items) { const p = batParentOf(i.id); if (p) (childOf[p] = childOf[p] || []).push(i); }
  for (const i of items) {
    if (batParentOf(i.id)) continue;
    const kids = childOf[i.id];
    if (kids) { out.push({ k:"grp", p:i, kids }); continue; }
    const skip = !batInScope(i, scope);
    const last = out[out.length - 1];
    if (skip) { if (last && last.k === "skip") last.items.push(i); else out.push({ k:"skip", items:[i] }); }
    else out.push({ k:"row", i });
  }
  return out;
}

// ── BAT primitives ──────────────────────────────────────────────────────────
function BatStatusDot({ s, size = 8 }) {
  const p = BAT_STATUS[s || ""];
  return <span style={{ width:size, height:size, borderRadius:size, background:s ? p.tx : "transparent",
    border: s ? "none" : "1px dashed "+T.faint, flexShrink:0, display:"inline-block" }}/>;
}
function BatStatusPill({ s }) {
  const p = BAT_STATUS[s || ""];
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:5, fontSize:TYPE.data, fontWeight:500,
      padding:"2px 8px", borderRadius:20, background:p.bg, border:"1px solid "+p.bd, color:p.tx,
      whiteSpace:"nowrap", letterSpacing:"0.03em", textTransform:"uppercase", fontFamily:T.sans }}>
      <BatStatusDot s={s} size={6}/>{p.label}
    </span>
  );
}
function BatStatusPicker({ value, onChange, h = 30 }) {
  return (
    <div style={{ display:"flex", gap:3, flexWrap:"wrap" }}>
      {["G","Y","R","NA"].map(k => {
        const p = BAT_STATUS[k], on = value === k;
        return (
          <button key={k} className="hit" title={p.short}
            onClick={e => { e.stopPropagation(); onChange(on ? "" : k); }}
            style={{ minWidth:30, height:h, padding:"0 11px", borderRadius:4, cursor:"pointer",
              fontSize:TYPE.body, fontWeight:500, fontFamily:T.sans, letterSpacing:"0.02em",
              background:on ? p.bg : T.surface, border:"1px solid "+(on ? p.bd : T.border),
              color:on ? p.tx : T.faint, boxShadow:on ? "inset 0 0 0 1px "+p.bd : "none",
              display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}>
            <BatStatusDot s={k} size={7}/>{k === "NA" ? "N/A" : p.label}
          </button>
        );
      })}
    </div>
  );
}
function BatStackBar({ c, w = 52, h = 5 }) {
  const order = ["G","Y","R","NA",""];
  const total = order.reduce((a,k) => a + (c[k]||0), 0) || 1;
  return (
    <div style={{ display:"flex", width:w, height:h, borderRadius:h, overflow:"hidden", background:T.rowBd, flexShrink:0 }}>
      {order.map(k => c[k] ? (
        <div key={k||"u"} style={{ width:(c[k]/total)*100+"%",
          background: k === "" ? T.border : BAT_STATUS[k].tx, opacity: k === "NA" ? 0.45 : 1 }}/>
      ) : null)}
    </div>
  );
}
const BatScopeChip = ({ scope, dim }) => {
  const p = scope === "Offshore" ? { bg:T.blueBg, bd:T.blueBd, tx:T.blue }
          : scope === "Onshore"  ? { bg:T.greenBg, bd:T.greenBd, tx:T.green }
          : { bg:T.slateBg, bd:T.slateBd, tx:T.slate };
  return <span style={{ fontSize:TYPE.data, fontWeight:500, padding:"1px 6px", borderRadius:3,
    background:p.bg, border:"1px solid "+p.bd, color:p.tx, letterSpacing:"0.03em", textTransform:"uppercase",
    whiteSpace:"nowrap", opacity:dim?0.5:1, fontFamily:T.sans }}>{scope}</span>;
};
const BatTechBadge = () => <span style={{ fontSize:TYPE.data, fontWeight:700, padding:"1px 4px", borderRadius:3,
  background:T.teal, color:"#fff", letterSpacing:"0.05em", verticalAlign:1, marginRight:5, fontFamily:T.sans }}>BAT</span>;
const BatXrefChip = ({ children }) => (
  <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:TYPE.data, fontFamily:T.sans,
    padding:"1px 7px 1px 5px", borderRadius:3, background:T.purpleBg, border:"1px solid "+T.purpleBd, color:T.purple,
    maxWidth:260, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
    <svg width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>
    {children}
  </span>
);

// An element's content width in CSS px (it must have no padding), kept up to date as the window, the sidebar or
// the zoom changes it: [ref, width]. It is read as the element mounts, so the first paint already has it, then
// kept by a ResizeObserver where there is one. 0 until the element mounts
function useElementWidth() {
  const [width, setWidth] = useState(0);
  const watcher = React.useRef(null);
  const ref = React.useCallback(el => {
    if (watcher.current) { watcher.current.disconnect(); watcher.current = null; }
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    watcher.current = new ResizeObserver(entries => setWidth(Math.round(entries[0].contentRect.width)));
    watcher.current.observe(el);
  }, []);
  return [ref, width];
}

// ── BAT tab — guided sweep ───────────────────────────────────────────────────
// Assessment state (verdict/ref/action/owner/target) lives on
// project.batAssessments, keyed by item id — the shipped BAT_TOPICS checklist
// itself is never mutated. Flags (topic needs a second look) live on
// project.batFlags. touched/cursor/openSkip/filter/done are pure UI/session
// state — where you are in the sweep, not what you've decided.
function BatTab({ project, onChange, notify }) {
  // Under about 720 px the topic list and a requirement's answer buttons do not fit side by side, so the list
  // moves above the requirements, both panes take their own height and the tab scrolls as a whole
  const [rootRef, width] = useElementWidth();
  const narrow = width > 0 && width < 720;
  const indent = narrow ? 0 : 44;   // answer rows line up under the requirement text when there is room
  const scope = batProjectScope(project);
  const assessments = project.batAssessments || {};
  const flags = project.batFlags || {};

  const [sel, setSel] = useState(BAT_TOPICS[0].id);
  const [touched, setTouched] = useState(() => new Set());
  const [cursor, setCursor] = useState(null);
  const [openSkip, setOpenSkip] = useState(false);
  const [filter, setFilter] = useState(null);
  const [done, setDone] = useState(0);

  const get = it => (batInScope(it, scope) ? (assessments[it.id]?.status || "") : "NA");
  const V = (id, f) => assessments[id]?.[f] || "";
  const setV = (id, f, v) => onChange({ ...project,
    batAssessments: { ...assessments, [id]: { ...assessments[id], [f]:v } } });
  const setStatus = (id, v) => {
    onChange({ ...project, batAssessments: { ...assessments, [id]: { ...assessments[id], status:v } } });
    setTouched(t => new Set(t).add(id)); setCursor(id); setDone(d => d+1);
  };
  const toggleFlag = topicId => onChange({ ...project, batFlags: { ...flags, [topicId]: !flags[topicId] } });

  const roll = t => {
    const c = { G:0, Y:0, R:0, NA:0, "":0, n:0 };
    for (const i of t.items) { if (i.group) continue; c[get(i)]++; c.n++; }
    c.applicable = c.n - c.NA; c.assessed = c.G + c.Y + c.R;
    return c;
  };
  const all = BAT_TOPICS.reduce((a,t) => { const c = roll(t); for (const k of ["G","Y","R","NA",""]) a[k] += c[k]; a.n += c.n; return a; }, { G:0, Y:0, R:0, NA:0, "":0, n:0 });
  const applicable = all.n - all.NA, assessed = all.G + all.Y + all.R, ready = all[""] === 0;

  const idx = BAT_TOPICS.findIndex(t => t.id === sel);
  const topic = BAT_TOPICS[idx], c = roll(topic);
  const blocks = batSweepBlocks(topic.items, scope);
  const parents = new Set(topic.items.map(i => batParentOf(i.id)).filter(Boolean));
  const queue = topic.items.filter(i => !i.group && batInScope(i, scope) && !parents.has(i.id));
  const next = BAT_TOPICS[idx+1], prev = BAT_TOPICS[idx-1];
  const firstOpen = queue.find(i => !get(i) && !touched.has(i.id));
  const cur = cursor || (firstOpen && firstOpen.id);

  const goTopic = id => { setSel(id); setCursor(null); setTouched(new Set()); setOpenSkip(false); };
  const advance = id => { const at = queue.findIndex(i => i.id === id); const nx = queue.slice(at+1).find(i => !get(i) && !touched.has(i.id)) || queue[at+1]; setCursor(nx ? nx.id : null); };

  useEffect(() => {
    const h = e => {
      if (!cur || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const m = { g:"G", y:"Y", r:"R", n:"NA" }[e.key.toLowerCase()];
      if (m) { e.preventDefault(); setStatus(cur, m); }
      if (e.key === "Enter") { e.preventDefault(); advance(cur); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  });

  const BatKey = ({ children }) => <kbd style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, padding:"1px 5px",
    borderRadius:3, border:"1px solid "+T.border, borderBottomWidth:2, background:T.surface, color:T.muted }}>{children}</kbd>;

  // w px wide, or the rest of the row without w; a field that does not fit moves to the next line, and one on a
  // line of its own shrinks to the row
  const Fld = ({ id, f, label, ph, w }) => (
    <label style={{ flex:w ? `0 1 ${w}px` : "1 1 160px", minWidth:0 }}>
      <div style={{ fontSize:TYPE.data, fontWeight:500, color:T.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4, fontFamily:T.sans }}>{label}</div>
      <input value={V(id,f)} placeholder={ph} onChange={e => setV(id, f, e.target.value)}
        style={{ width:"100%", fontSize:TYPE.body, fontFamily:T.sans, color:T.text, border:"1px solid "+T.border,
          borderRadius:5, padding:"6px 8px", outline:"none", background:T.surface, transition:"border-color .15s" }}
        onFocus={e => e.target.style.borderColor = T.teal} onBlur={e => e.target.style.borderColor = T.border}/>
    </label>
  );

  const Row = ({ it, sub }) => {
    const s = get(it), p = BAT_STATUS[s], on = it.id === cur;
    return (
      <div onClick={() => setCursor(it.id)} style={{ border:"1px solid "+(on ? T.tealBd : T.rowBd),
        borderLeft:"3px solid "+(s ? p.tx : on ? T.teal : T.rowBd), borderRadius:7, background:T.surface,
        padding:"11px 13px", marginLeft:sub?12:0, boxShadow:on ? "0 0 0 3px "+T.tealBg : "none", flexShrink:0 }}>
        <div style={{ display:"flex", gap:10 }}>
          <span style={{ fontSize:TYPE.body, fontWeight:500, fontFamily:T.sans, color:on ? T.teal : T.faint,
            fontVariantNumeric:"tabular-nums", paddingTop:2, width:34, flexShrink:0 }}>{it.id}</span>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:TYPE.cell, lineHeight:1.55, fontFamily:T.sans, color:T.text }}>{it.bat && <BatTechBadge/>}{it.lead}</div>
            {it.bullets && <ul style={{ margin:"7px 0 0", padding:"0 0 0 16px", fontSize:TYPE.body, lineHeight:1.6, fontFamily:T.sans, color:T.slate }}>
              {it.bullets.map((b,j) => <li key={j}>{b}</li>)}</ul>}
            {it.tail && <div style={{ fontSize:TYPE.data, lineHeight:1.5, fontFamily:T.sans, color:T.muted, marginTop:6, fontStyle:"italic" }}>{it.tail}</div>}
            <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:7, flexWrap:"wrap" }}>
              <span style={{ fontSize:TYPE.data, fontFamily:T.sans, color:T.faint }}>Evidence expected · {batEvid(it)}</span>
              {it.xref && <BatXrefChip>{it.xref.replace(/^add to\s*/i,"")}</BatXrefChip>}
            </div>
          </div>
          {it.scope !== "Both" && <BatScopeChip scope={it.scope}/>}
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginTop:10, paddingLeft:indent, flexWrap:"wrap" }}>
          <BatStatusPicker value={s} onChange={v => setStatus(it.id, v)}/>
          {on && !s && <span style={{ display:"inline-flex", alignItems:"center", gap:5, fontSize:TYPE.data, fontFamily:T.sans, color:T.faint }}>
            <BatKey>G</BatKey><BatKey>Y</BatKey><BatKey>R</BatKey><BatKey>N</BatKey> set · <BatKey>↵</BatKey> next</span>}
        </div>
        {s && s !== "NA" && (
          <>
            <div style={{ display:"flex", gap:10, marginTop:10, paddingLeft:indent, flexWrap:"wrap" }}>
              <Fld id={it.id} f="ref" label="Status / report ref" ph="e.g. ENV-REP-014 §4.2" w={210}/>
              <Fld id={it.id} f="action" label={s === "G" ? "Comment (optional)" : "Action to close the gap"} ph={s === "G" ? "Evidence noted in reference" : "Describe the action…"}/>
              {s !== "G" && <Fld id={it.id} f="owner" label="Owner" ph="Assign…" w={132}/>}
              {s !== "G" && <Fld id={it.id} f="due" label="Target" ph="W__ · 2026" w={92}/>}
            </div>
            {on && <div style={{ display:"flex", alignItems:"center", gap:9, marginTop:9, paddingLeft:indent }}>
              <button className="hit" onClick={() => advance(it.id)}
                style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, padding:"4px 10px", borderRadius:5,
                  border:"1px solid "+T.tealBd, background:"transparent", color:T.teal, cursor:"pointer" }}>
                Save &amp; next requirement ↵
              </button>
            </div>}
          </>
        )}
      </div>
    );
  };

  const flagged = !!flags[sel];
  const jumpUnassessed = () => { const t = BAT_TOPICS.find(t => roll(t)[""] > 0); if (t) goTopic(t.id); };
  const shown = filter !== null ? BAT_TOPICS.filter(t => roll(t)[filter] > 0) : BAT_TOPICS;


  return (
    <div ref={rootRef} style={{ flex:1, minHeight:0, margin:"-1.25rem", display:"flex", flexDirection:"column" }}>
      <div style={{ padding:"0.6rem 1rem 0.5rem", background:T.surface, borderBottom:"1px solid "+T.border,
        display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        <div>
          <div style={{ fontSize:14, fontWeight:600, fontFamily:T.sans, color:T.text }}>BAT evaluation — guided sweep</div>
          <div style={{ fontSize:TYPE.data, fontFamily:T.sans, color:T.muted, marginTop:2 }}>GL0300 mini-BAT · {batInScope({scope:"Both"}, scope) && scope} scope</div>
        </div>
        <button
          onClick={() => notify(ready ? "BAT statement generation — not yet available" : "Assess every item in scope before generating the statement")}
          style={{ marginLeft:"auto", padding:"6px 14px", fontSize:12, borderRadius:6, fontFamily:T.sans, fontWeight:500,
            cursor:"pointer", whiteSpace:"nowrap",
            border:"1px solid "+(ready ? T.purpleBd : T.border), background:ready ? T.purple : T.surface,
            color:ready ? "#fff" : T.faint, opacity:ready ? 1 : 0.6 }}>
          Generate BAT statement
        </button>
      </div>

      <div style={{ flex:1, overflowY:"auto", padding:"0.9rem 1rem", display:"flex", flexDirection:"column", gap:10, minHeight:0 }}>
        {/* KPI tile row — same vocabulary as the other toolkit tabs. One row; in a narrow pane a tile is never
            narrower than its label and figure, and the next tile moves to another row when the row runs out of room.
            Starting each tile from 18 % of the row balances the rows (4 + 3, 3 + 4, 2 + 3 + 2) rather than 6 + 1 */}
        <div style={{ display:"flex", gap:8, flexShrink:0, flexWrap:narrow ? "wrap" : undefined }}>
          {[
            { label:"Requirements in scope", value:applicable, of:all.n, flex:1.3 },
            { label:"Assessed", value:(applicable ? Math.round(assessed/applicable*100) : 0)+"%", suffix:`${assessed} of ${applicable}`, flex:1.35 },
            { label:"Compliant", value:all.G, bg:T.greenBg, bd:T.greenBd, tx:T.green, active:filter==="G", onClick:() => setFilter(filter==="G"?null:"G") },
            { label:"Partial", value:all.Y, bg:T.amberBg, bd:T.amberBd, tx:T.amber, active:filter==="Y", onClick:() => setFilter(filter==="Y"?null:"Y") },
            { label:"Gaps", value:all.R, bg:T.redBg, bd:T.redBd, tx:T.red, active:filter==="R", onClick:() => setFilter(filter==="R"?null:"R") },
            { label:"Unassessed", value:all[""], bg:all[""]?T.surface2:T.surface, tx:all[""]?T.text:T.faint, active:filter==="", onClick:() => setFilter(filter===""?null:""), flex:1.1 },
            { label:"N/A · out of scope", value:all.NA, bg:T.surface2, tx:T.muted, flex:1.2 },
          ].map((k,i) => (
            <div key={i} onClick={k.onClick} style={{ flex:narrow ? `${k.flex||1} 1 18%` : k.flex||1, background:k.bg||T.surface, border:"1px solid "+(k.bd||T.border),
              borderRadius:8, padding:"8px 12px", cursor:k.onClick?"pointer":"default",
              outline:k.active?"2px solid "+(k.bd||T.border):"none", outlineOffset:-1, minWidth:narrow ? "max-content" : 0 }}>
              <div style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:k.tx||T.muted, letterSpacing:"0.04em",
                textTransform:"uppercase", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{k.label}</div>
              <div style={{ display:"flex", alignItems:"baseline", gap:5, marginTop:3 }}>
                <span style={{ fontSize:20, fontWeight:500, fontFamily:T.sans, color:k.tx||T.text, fontVariantNumeric:"tabular-nums" }}>{k.value}</span>
                {k.of !== undefined && <span style={{ fontSize:TYPE.body, fontFamily:T.sans, color:T.faint }}>/ {k.of}</span>}
                {k.suffix && <span style={{ fontSize:TYPE.body, fontFamily:T.sans, color:k.tx||T.faint, opacity:0.8 }}>{k.suffix}</span>}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display:"flex", alignItems:"center", gap:10, flexShrink:0, padding:"0 2px", flexWrap:"wrap" }}>
          <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans,
            letterSpacing:"0.04em", textTransform:"uppercase", padding:"3px 9px", borderRadius:3, whiteSpace:"nowrap",
            background:ready?T.greenBg:T.amberBg, border:"1px solid "+(ready?T.greenBd:T.amberBd), color:ready?T.green:T.amber }}>
            {ready ? "Ready to issue" : `BAT statement blocked · ${all[""]} unassessed`}
          </span>
          {!ready && <button className="hit" onClick={jumpUnassessed}
            style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, padding:"4px 10px", borderRadius:5,
              border:"1px solid "+T.tealBd, background:"transparent", color:T.teal, cursor:"pointer" }}>Next open topic →</button>}
          {filter !== null && <span onClick={() => setFilter(null)} style={{ fontSize:TYPE.body, fontFamily:T.sans, color:T.teal, cursor:"pointer" }}>
            Queue filtered to {BAT_STATUS[filter].label.toLowerCase()} — clear ×</span>}
          <span style={{ marginLeft:"auto", fontSize:TYPE.data, fontFamily:T.sans, color:T.faint, fontVariantNumeric:"tabular-nums" }}>
            GL0300 rev C · {done} answered this session</span>
        </div>

        <div style={{ display:"flex", flexDirection:narrow ? "column" : undefined, gap:12, flex:narrow ? "none" : 1, minHeight:0 }}>
          {/* topic queue — its own column, or above the requirements in a narrow pane, about five topics high */}
          <div style={{ width:narrow ? undefined : 232, maxHeight:narrow ? 220 : undefined, flexShrink:0, background:T.surface, border:"1px solid "+T.border, borderRadius:8, display:"flex", flexDirection:"column", minHeight:0 }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 12px", borderBottom:"1px solid "+T.rowBd, justifyContent:"space-between", flexShrink:0 }}>
              <span style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:T.faint, letterSpacing:"0.08em", textTransform:"uppercase" }}>
                {filter !== null ? BAT_STATUS[filter].label+" topics" : "All topics"}</span>
              {filter !== null
                ? <span onClick={() => setFilter(null)} style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:T.teal, cursor:"pointer" }}>Clear ×</span>
                : <span style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:T.muted, fontVariantNumeric:"tabular-nums" }}>{assessed}/{applicable}</span>}
            </div>
            <div style={{ overflowY:"auto", flex:1, padding:"5px 6px 8px" }}>
              {shown.map(t => {
                const tc = roll(t), out = tc.applicable === 0, on = t.id === sel, fin = !out && tc.assessed === tc.applicable;
                return (
                  <div key={t.id} onClick={() => goTopic(t.id)} style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 8px",
                    borderRadius:6, cursor:"pointer", background:on?T.tealBg:"transparent", border:"1px solid "+(on?T.tealBd:"transparent"),
                    opacity:out?0.5:1, marginBottom:1 }}>
                    <span style={{ width:17, fontSize:TYPE.data, fontFamily:T.sans, color:on?T.teal:T.faint, textAlign:"right", fontVariantNumeric:"tabular-nums", flexShrink:0 }}>{t.id}</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:5, minWidth:0 }}>
                        <span style={{ fontSize:TYPE.body, fontWeight:on?600:400, fontFamily:T.sans, color:on?T.teal:T.text,
                          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.title}</span>
                        {flags[t.id] && <span title="Flagged for review" style={{ fontSize:TYPE.data, color:T.amber, flexShrink:0 }}>⚑</span>}
                      </div>
                      <div style={{ marginTop:4 }}><BatStackBar c={tc} w="100%" h={3}/></div>
                    </div>
                    <span style={{ width:16, textAlign:"right", flexShrink:0, fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans,
                      color:fin?T.green:T.faint, fontVariantNumeric:"tabular-nums" }}>{out?"–":fin?"✓":tc.applicable-tc.assessed}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* focus column */}
          <div style={{ flex:1, minWidth:0, background:T.surface, border:"1px solid "+T.border, borderRadius:8, display:"flex", flexDirection:"column", minHeight:0 }}>
            <div style={{ display:"flex", alignItems:"flex-start", gap:10, padding:"11px 16px", borderBottom:"1px solid "+T.rowBd, justifyContent:"space-between", flexShrink:0, flexWrap:"wrap" }}>
              <div>
                <div style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:T.faint, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:5 }}>
                  Topic {idx+1} of {BAT_TOPICS.length}</div>
                <div style={{ display:"flex", alignItems:"center", gap:9, flexWrap:"wrap" }}>
                  <h2 style={{ fontSize:16, fontWeight:600, fontFamily:T.sans, color:T.text, margin:0 }}>{topic.id}. {topic.title}</h2>
                  <BatScopeChip scope={topic.scope}/>
                  {flagged && <span style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, letterSpacing:"0.04em", textTransform:"uppercase",
                    padding:"3px 8px", borderRadius:3, background:T.amberBg, border:"1px solid "+T.amberBd, color:T.amber, whiteSpace:"nowrap" }}>⚑ Flagged for review</span>}
                </div>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                <div style={{ display:"flex", gap:12 }}>
                  {["G","Y","R"].map(k => <span key={k} style={{ display:"inline-flex", alignItems:"center", gap:5, fontSize:TYPE.body, fontFamily:T.sans, color:T.muted }}>
                    <BatStatusDot s={k} size={7}/>{c[k]}</span>)}
                </div>
                <span style={{ fontSize:TYPE.body, fontWeight:500, fontFamily:T.sans, color:T.muted, fontVariantNumeric:"tabular-nums" }}>{c.assessed}/{c.applicable} done</span>
              </div>
            </div>

            <div style={{ overflowY:"auto", flex:1, padding:"12px 16px", display:"flex", flexDirection:"column", gap:9 }}>
              {blocks.map((b,bi) => {
                if (b.k === "skip") return (
                  <div key={"s"+bi} style={{ border:"1px dashed "+T.border, borderRadius:6, background:T.surface2, padding:"7px 11px", flexShrink:0 }}>
                    <div {...clickable(() => setOpenSkip(!openSkip), (openSkip?"Hide":"Show")+" skipped rows")}
                      style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer" }}>
                      <BatStatusPill s="NA"/>
                      <span style={{ fontSize:TYPE.body, fontFamily:T.sans, color:T.muted, flex:1 }}>
                        {b.items.length} row{b.items.length>1?"s":""} skipped — out of scope, recorded as N/A in the report</span>
                      <span style={{ fontSize:TYPE.data, fontWeight:500, fontFamily:T.sans, color:T.teal }}>
                        {openSkip?"Hide":"Show"} {b.items.map(i=>i.id).join(", ")}</span>
                    </div>
                    {openSkip && b.items.map(i => (
                      <div key={i.id} style={{ display:"flex", gap:8, marginTop:7, fontSize:TYPE.body, lineHeight:1.5, fontFamily:T.sans, color:T.faint }}>
                        <span style={{ width:34, flexShrink:0 }}>{i.id}</span><span style={{ flex:1 }}>{i.lead}</span><BatScopeChip scope={i.scope} dim/>
                      </div>
                    ))}
                  </div>
                );
                if (b.k === "grp") {
                  const kc = b.kids.filter(k => batInScope(k, scope)), kd = kc.filter(k => get(k)).length;
                  return (
                    <div key={b.p.id} style={{ border:"1px solid "+T.border, borderRadius:8, background:T.surface2, overflow:"hidden", flexShrink:0 }}>
                      <div style={{ padding:"9px 13px", borderBottom:"1px solid "+T.rowBd, background:T.surface }}>
                        <div style={{ display:"flex", gap:10, alignItems:"baseline" }}>
                          <span style={{ fontSize:TYPE.body, fontWeight:500, fontFamily:T.sans, color:T.faint, width:34, flexShrink:0, fontVariantNumeric:"tabular-nums" }}>{b.p.id}</span>
                          <div style={{ flex:1, fontSize:TYPE.cell, fontWeight:500, lineHeight:1.5, fontFamily:T.sans, color:T.text }}>{b.p.lead}</div>
                          <span style={{ fontSize:TYPE.data, fontFamily:T.sans, color:T.faint, whiteSpace:"nowrap" }}>{kd}/{kc.length} techniques</span>
                        </div>
                      </div>
                      <div style={{ padding:"9px 11px", display:"flex", flexDirection:"column", gap:7 }}>
                        {b.kids.map(k => batInScope(k, scope)
                          ? <Row key={k.id} it={k} sub/>
                          : <div key={k.id} style={{ display:"flex", gap:8, alignItems:"center", padding:"5px 11px 5px 22px", fontSize:TYPE.body, fontFamily:T.sans, color:T.faint }}>
                              <span style={{ width:34 }}>{k.id}</span>
                              <span style={{ flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{k.lead}</span>
                              <BatStatusPill s="NA"/>
                            </div>)}
                      </div>
                    </div>
                  );
                }
                return <Row key={b.i.id} it={b.i}/>;
              })}
            </div>

            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, padding:"9px 14px",
              borderTop:"1px solid "+T.rowBd, background:T.surface2, flexShrink:0, borderRadius:"0 0 8px 8px" }}>
              <button onClick={() => prev && goTopic(prev.id)}
                style={{ visibility:prev?"visible":"hidden", maxWidth:220, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                  fontSize:12, fontFamily:T.sans, padding:"7px 14px", borderRadius:6, border:"1px solid "+T.border, background:T.surface, color:T.text, cursor:"pointer" }}>
                ◀ {prev && prev.id+". "+prev.title}
              </button>
              <div style={{ display:"flex", gap:8 }}>
                <button className="hit" onClick={() => toggleFlag(sel)}
                  style={{ fontSize:12, fontFamily:T.sans, fontWeight:500, padding:"7px 14px", borderRadius:6, cursor:"pointer",
                    border:"1px solid "+(flagged?T.amberBd:T.tealBd), background:flagged?T.amberBg:"transparent", color:flagged?T.amber:T.teal }}>
                  {flagged ? "⚑ Flagged — undo" : "Flag topic for review"}
                </button>
                <button onClick={() => next && goTopic(next.id)}
                  style={{ maxWidth:240, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                    fontSize:12, fontFamily:T.sans, fontWeight:500, padding:"7px 14px", borderRadius:6, border:"1px solid "+T.teal,
                    background:T.teal, color:"#fff", cursor:"pointer" }}>
                  {next ? next.id+". "+next.title : "Finish sweep"} ▶
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProjectView({ project, allProjects, onChange, onDelete, initialTab }) {
  // A project with entries opens on its Dashboard; a new or empty one on its set-up
  const [tab, setTab] = useState(() => initialTab
    || (((project.aspects||[]).length || (project.opportunities||project.opps||[]).length) ? "dashboard" : "info"));
  // One toast system for the whole project shell (D3). Children call notify(msg).
  const [toast, setToast]                 = useState("");
  const toastTimer = React.useRef(null);
  const notify = (msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2500);
  };
  const [editAspect, setEditAspect]       = useState(null);
  const [editOpp, setEditOpp]             = useState(null);
  const [screeningBack, setScreeningBack] = useState(null);   // Screening as left for a register entry
  const [dashFilter, setDashFilter]       = useState("all");
  const [aspFilter, setAspFilter]         = useState("All");
  const [aspSort,   setAspSort]           = useState({ col:null, dir:"asc" });
  const [oppSort,   setOppSort]           = useState({ col:null, dir:"asc" });
  const [selectedAsp, setSelectedAsp]     = useState(new Set());
  const [selectedOpp, setSelectedOpp]     = useState(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);     // a picked project file awaiting "Replace"
  const [armedDelSession, armDelSession]  = useArmedConfirm();  // session id armed for delete
  // A new workshop session puts the cursor in its first name
  const [focusSession, setFocusSession]   = useState(null);
  useEffect(() => {
    if (!focusSession) return;
    const el = document.querySelector(`[data-session="${focusSession}"] input[placeholder="Full name"]`);
    if (el) el.focus();
    setFocusSession(null);
  }, [focusSession]);
  const [clFrom, setClFrom] = useState(() => {
    const d=new Date(); d.setDate(d.getDate()-d.getDay()); d.setHours(0,0,0,0);
    return d.toISOString().slice(0,10);
  });
  const [clTo, setClTo] = useState(() => {
    const d=new Date(); d.setDate(d.getDate()+(6-d.getDay())); d.setHours(23,59,59,999);
    return d.toISOString().slice(0,10);
  });

  const aspects = project.aspects || [];
  const opps    = project.opportunities || project.opps || [];

  // ── Export / Import ──────────────────────────────────────────────────────
  const exportProject = () => {
    const payload = {
      _envToolkitVersion: "1.0",
      _exportedAt: new Date().toISOString(),
      project: project,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type:"application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    const slug = (project.name||"project").replace(/[^a-z0-9]/gi,"_").toLowerCase();
    a.download = `${slug}_${new Date().toISOString().slice(0,10)}.envproject`;
    a.click();
    URL.revokeObjectURL(url);
  };


  // ── PDF Report export ────────────────────────────────────────────────────────
  const exportPDF = () => {
    try {
      const esc = v => String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
      const dateStr = new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
      const nb3  = n => Number(n||0).toLocaleString("nb-NO",{minimumFractionDigits:3,maximumFractionDigits:3});
      const fmtT = kg => kg>=1000?nb3(kg/1000)+" tCO\u2082e":Math.round(kg).toLocaleString("nb-NO")+" kg CO\u2082e";
      const fp = project.footprintSummary;
      const sigCnt    = aspects.filter(a=>calcSig(a)==="SIGNIFICANT").length;
      const actionCnt = aspects.filter(a=>a.status==="Action").length;
      const totalAll  = aspects.length + opps.length;
      const SEC = t=>'<p class="sec">'+t+'</p>';
      const LBL = t=>'<p class="lbl">'+t+'</p>';

      // risk matrix cells
      const mGrid={};
      // unscored aspects (no consequence or probability yet) are not plotted
      aspects.forEach(a=>{if(!isAspectScored(a))return;const sv=Math.min(5,Math.max(1,parseInt(a.severity)||0));const pb=Math.min(5,Math.max(1,parseInt(a.probability)||0));if(sv&&pb){const k=sv+","+pb;if(!mGrid[k])mGrid[k]=[];mGrid[k].push(a);}});
      const zCls=(sv,pb)=>{const z=matrixZone(sv,pb);return z==="SIGNIFICANT"?"z-s":z==="MEDIUM"?"z-m":"z-l";};
      const cLbl={5:"Catastrophic",4:"Major",3:"Moderate",2:"Minor",1:"Negligible"};
      const pLbl={1:"Very unlikely",2:"Unlikely",3:"Possible",4:"Likely",5:"Very likely"};
      const pRng={1:"0\u20131%",2:"1\u20135%",3:"5\u201325%",4:"25\u201350%",5:"50\u2013100%"};
      let rRows="";
      // each aspect a ring in its significance colour with its short ref inside, as in the app
      const rRing=a=>'<span class="rring">'+riskRingSvg(calcSig(a)||"Low",a.status==="Info",!!riskReqWords(a),shortRef(a.ref),30)+'</span>';
      [5,4,3,2,1].forEach(sv=>{let cells="";[1,2,3,4,5].forEach(pb=>{const items=mGrid[sv+","+pb]||[];const rings=items.map(rRing).join("");cells+='<td class="'+zCls(sv,pb)+'"><span class="cs">'+(sv*pb)+'</span>'+(rings?'<div class="rings">'+rings+'</div>':'')+'</td>';});rRows+='<tr><td class="axc"><div class="axn">'+sv+'</div><div class="axl">'+cLbl[sv]+'</div></td>'+cells+'</tr>';});
      let pHdr="";[1,2,3,4,5].forEach(pb=>{pHdr+='<td class="axb"><div class="axn">'+pb+'</div><div class="axl">'+pLbl[pb]+'</div><div class="axr">'+pRng[pb]+'</div></td>';});

      // opp matrix cells: each opportunity a business value ring with its short ref inside
      const oRing=o=>'<span class="oring">'+bizRingSvg(bizValueOf(o),shortRef(o.ref),30)+'</span>';
      const oGrid={};
      // unscored opportunities (no environmental value or feasibility yet) are not plotted
      opps.forEach(o=>{if(!isOppScored(o))return;const ev=Math.min(5,Math.max(1,parseInt(o.envValue)||1));const fe=Math.min(5,Math.max(1,parseInt(o.feasibility)||1));const k=ev+","+fe;if(!oGrid[k])oGrid[k]=[];oGrid[k].push(o);});
      // matrix cells take their quadrant from oppQuadrant, like the register rows below, so the two never differ
      const oQ   =(ev,fe)=>oppQuadrant({envValue:ev,feasibility:fe});
      const oQcls=(ev,fe)=>["q-n","q-b","q-p","q-g"][oQ(ev,fe).rank];
      const oQc  =(ev,fe)=>oQ(ev,fe).c;
      const oQL  =(ev,fe)=>oQ(ev,fe).label;
      const oCr =(ev,fe)=>(ev===5&&fe===5)||(ev===3&&fe===5)||(ev===5&&fe===3)||(ev===3&&fe===3);
      const eLbl={1:"Negligible",2:"Minor",3:"Moderate",4:"Significant",5:"Major"};
      const fLbl2={5:"Easy",4:"Achievable",3:"Moderate",2:"Difficult",1:"Very difficult"};
      let oRows="";
      [5,4,3,2,1].forEach(fe=>{let cells="";[1,2,3,4,5].forEach(ev=>{const c=oQc(ev,fe);const items=oGrid[ev+","+fe]||[];const lbl=items.length===0&&oCr(ev,fe)?'<span class="qlbl" style="color:'+c+'">'+oQL(ev,fe)+'</span>':"";const dots=items.map(oRing).join("");cells+='<td class="'+oQcls(ev,fe)+'" style="text-align:center;vertical-align:middle">'+lbl+dots+'</td>';});oRows+='<tr><td class="axc"><div class="axn">'+fe+'</div><div class="axl">'+fLbl2[fe]+'</div></td>'+cells+'</tr>';});
      let eHdr="";[1,2,3,4,5].forEach(ev=>{eHdr+='<td class="axb"><div class="axn">'+ev+'</div><div class="axl">'+eLbl[ev]+'</div></td>';});

      // table rows — exact column order as the web app (score omitted)
      const phaseChips = v => {
        const phases = (v||"").split(",").map(p=>p.trim()).filter(Boolean);
        return phases.length
          ? phases.map(p=>'<span class="chip sl">'+esc(PHASE_ABBR[p]||p.slice(0,3))+'</span>').join("")
          : '<span class="dash">&#8212;</span>';
      };
      const NOT_SCORED = '<span class="chip sl">Not scored</span>';
      let riskRows="";
      aspects.forEach(a=>{
        const s   = calcSig(a);
        const sc  = s==="SIGNIFICANT"?"s":s==="MEDIUM"?"m":"l";
        const cat = getCategoryLabel(a);
        const shortCat = cat ? (CAT_SHORT[cat] || cat.replace(/^[0-9]+\. */,"")) : "";
        const phaseHtml = phaseChips(a.phase);
        const catHtml  = shortCat ? '<span class="chip sl">'+esc(shortCat)+'</span>' : '<span class="dash">&#8212;</span>';
        const isAbn    = a.condition==="Abnormal" || a.condition==="Emergency";
        const abnHtml  = isAbn ? '<span class="chip am">'+esc(a.condition)+'</span>' : '<span class="dash">&#8212;</span>';
        riskRows += '<tr>'
          +'<td><span class="ref">'+esc(a.ref)+'</span></td>'
          +'<td style="white-space:nowrap">'+phaseHtml+'</td>'
          +'<td style="white-space:nowrap">'+catHtml+'</td>'
          +'<td>'
            +(a.area?'<div class="area">'+esc(a.area)+'</div>':'')
            +'<div style="font-weight:500">'+esc(a.aspect||"")+'</div>'
          +'</td>'
          +'<td style="text-align:center">'+abnHtml+'</td>'
          +'<td style="text-align:center">'+(s?'<span class="sig '+sc+'">'+esc(s)+'</span>':NOT_SCORED)+'</td>'
          +'<td style="text-align:center;color:var(--muted)">'+esc(a.status)+'</td>'
          +'</tr>';
      });

      let oppRows="";
      opps.forEach(o=>{
        const q   = oppQuadrant(o);   // same priority vocabulary as the register, "Not scored" included
        const ghg = calcGhgTotal(o);
        const matC = o.materiality&&o.materiality.startsWith("Inside")?"var(--teal)":o.materiality&&o.materiality.startsWith("Outside")?"var(--blue)":"var(--purple)";
        oppRows += '<tr>'
          +'<td><span class="ref p">'+esc(o.ref)+'</span></td>'
          +'<td style="white-space:nowrap">'+phaseChips(o.phase)+'</td>'
          +'<td style="white-space:nowrap">'+(o.type?'<span class="chip pu">'+esc(o.type)+'</span>':'<span class="dash">&#8212;</span>')+'</td>'
          +'<td>'
            +'<div style="font-weight:500">'+esc(o.description||"")+'</div>'
            +(o.envBenefit?'<div class="benefit">'+esc(o.envBenefit)+'</div>':'')
          +'</td>'
          +'<td style="text-align:center">'+(q.rank<0?NOT_SCORED:'<span style="font-size:9px;font-weight:600;color:'+q.c+'">'+esc(q.label)+'</span>')+'</td>'
          +'<td class="num" style="text-align:center;color:var(--teal)">'+(ghg?fmtT(ghg):'<span class="dash">&#8212;</span>')+'</td>'
          +'<td style="text-align:center">'+(o.materiality?'<span style="font-size:9px;color:'+matC+'">'+esc(o.materiality)+'</span>':'<span class="dash">&#8212;</span>')+'</td>'
          +'</tr>';
      });

      // legend strings
      const SWROW=(bg,bd,c,z,d)=>'<div class="lrow"><div class="lsw" style="background:'+bg+';border-color:'+bd+'"></div><div class="ltx"><strong style="color:'+c+'">'+z+'</strong> &#8212; '+d+'</div></div>';
      const zLgnd=[["var(--red-bg)","var(--red-bd)","var(--red)","SIGNIFICANT","Immediate action required"],["var(--amber-bg)","var(--amber-bd)","var(--amber)","MEDIUM","Active management required"],["var(--green-bg)","var(--green-bd)","var(--green)","Low","Standard controls sufficient"]].map(([bg,bd,c,z,d])=>SWROW(bg,bd,c,z,d)).join("");
      const bizLgnd=[...BIZ_VALUE_KEY,{v:0,l:"Not scored",apart:false}].map(({v,l,apart})=>'<div class="lrow" style="align-items:center;margin-bottom:5px'+(apart?";border-top:1px solid var(--border);padding-top:5px":"")+'">'+bizRingSvg(v,undefined,16)+'<span class="ltx">'+l+'</span></div>').join("");
      const riskLgnd=RISK_RING_KEY.map(({l,sig,info,req,apart})=>'<div class="lrow" style="align-items:center;margin-bottom:5px'+(apart?";border-top:1px solid var(--border);padding-top:5px":"")+'">'+riskRingSvg(sig,info,req,undefined,16)+'<span class="ltx">'+l+'</span></div>').join("");
      const cLgnd=[["5","Catastrophic","Irreversible damage; prosecution risk."],["4","Major","Lasting damage; regulatory breach."],["3","Moderate","Noticeable harm; 1&#8211;2 year recovery."],["2","Minor","Localised; months recovery."],["1","Negligible","No lasting effect."]].map(([n,l,d])=>'<div class="scale"><strong>'+n+' &#8212; '+l+'</strong><span> &#8212; '+d+'</span></div>').join("");
      const pLgnd=[["5","Very likely","50&#8211;100%","Will occur without controls."],["4","Likely","25&#8211;50%","Expected at some point."],["3","Possible","5&#8211;25%","Occurred in similar projects."],["2","Unlikely","1&#8211;5%","Rare; no credible mechanism."],["1","Very unlikely","0&#8211;1%","No realistic pathway."]].map(([n,l,r,d])=>'<div class="scale"><strong>'+n+' &#8212; '+l+' ('+r+')</strong><span> &#8212; '+d+'</span></div>').join("");
      const oQLgnd=[["var(--purple-bg)","var(--purple-bd)","var(--purple)","Pursue","Low env + high feasibility"],["var(--green-bg)","var(--green-bd)","var(--green)","Quick win","High env + high feasibility"],["var(--blue-bg)","var(--blue-bd)","var(--blue)","Plan","High env + low feasibility"],["var(--surface2)","var(--slate-bd)","var(--slate)","Deprioritize","Low env + low feasibility"]].map(([bg,bd,c,z,d])=>SWROW(bg,bd,c,z,d)).join("");
      const eLgnd=["5 &#8212; Major","4 &#8212; Significant","3 &#8212; Moderate","2 &#8212; Minor","1 &#8212; Negligible"].map(t=>'<div class="scale"><strong>'+t+'</strong></div>').join("");
      const fLgnd=["5 &#8212; Easy","4 &#8212; Achievable","3 &#8212; Moderate","2 &#8212; Difficult","1 &#8212; Very difficult"].map(t=>'<div class="scale"><strong>'+t+'</strong></div>').join("");

      const pName = esc(project.name||"Untitled Project");
      const html =
        '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>'+pName+'</title>'
        +'<link rel="preconnect" href="https://fonts.googleapis.com"/>'
        +'<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>'
        +'<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet"/>'
        +'<style>'
        // The report always prints light — light-theme token literals, single source for the sheet
        +':root{--surface:#FFFFFF;--surface2:#FAFAF8;--text:#1A1C1E;--muted:#6B7280;--faint:#9CA3AF;--border:#DDD9D0;--row-bd:#F0EDE6;'
        +'--teal:#0F6E56;--teal-bg:#E1F5EE;--teal-bd:#9FE1CB;--teal-dk:#085041;'
        +'--red:#A32D2D;--red-bg:#FCEBEB;--red-bd:#F09595;--amber:#856404;--amber-bg:#FFFBE6;--amber-bd:#FFD700;'
        +'--green:#27500A;--green-bg:#EAF3DE;--green-bd:#97C459;--purple:#3C3489;--purple-bg:#EEEDFE;--purple-bd:#AFA9EC;'
        +'--blue:#0C447C;--blue-bg:#E6F1FB;--blue-bd:#85B7EB;--slate:#455A64;--slate-bg:#ECEFF1;--slate-bd:#B0BEC5;'
        +'--ring-green:#3B6D11;--ring-amber:#BA7517;--ring-red:#791F1F;--ring-grey:#607D8B;--ring-track:#E1DDD4;}'
        +'*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}'
        +"body{font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--text);background:#fff}"
        +'@page{size:A4 landscape;margin:14mm 12mm}'
        +'@media print{.np{display:none !important}}'
        +'.np{position:fixed;top:16px;right:16px;z-index:100;display:flex;gap:8px;align-items:center;background:rgba(255,255,255,.95);padding:8px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.15)}'
        +".np button{font:500 12px 'Inter',system-ui,sans-serif;padding:8px 18px;border-radius:6px;cursor:pointer}"
        +'.np .prim{background:var(--teal);color:#fff;border:1px solid var(--teal)}'
        +'.np .close{background:var(--surface);color:var(--muted);border:1px solid var(--border)}'
        +'.np span{font-size:10px;color:var(--faint)}'
        +'.rhead{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:12px;border-bottom:2px solid var(--teal);margin-bottom:16px}'
        +'.pname{font-size:19px;font-weight:600;color:var(--teal-dk);letter-spacing:-0.005em}'
        +'.pmeta{font-size:10px;color:var(--muted);margin-top:4px;line-height:1.7}'
        +'.pmeta strong{color:var(--text);font-weight:500}'
        +'.rtitle{text-align:right}'
        +'.rtitle .t1{font-size:9px;text-transform:uppercase;letter-spacing:0.08em;color:var(--teal-dk);font-weight:600}'
        +'.rtitle .t2{font-size:10px;color:var(--muted);margin-top:2px}'
        +'.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px}'
        +'.kpi{padding:10px;border-radius:7px;border:1px solid var(--border);background:var(--surface);text-align:center}'
        +'.kpi .v{font-size:23px;font-weight:500;line-height:1;color:var(--text)}'
        +'.kpi .l{font-size:9px;margin-top:4px;text-transform:uppercase;letter-spacing:0.06em;font-weight:500;color:var(--muted)}'
        +'.kpi.red{background:var(--red-bg);border-color:var(--red-bd)}.kpi.red .v,.kpi.red .l{color:var(--red)}'
        +'.kpi.amber{background:var(--amber-bg);border-color:var(--amber-bd)}.kpi.amber .v,.kpi.amber .l{color:var(--amber)}'
        +'.kpi.purple{background:var(--purple-bg);border-color:var(--purple-bd)}.kpi.purple .v,.kpi.purple .l{color:var(--purple)}'
        +'.sec{font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--teal-dk);border-bottom:1px solid var(--border);padding-bottom:5px;margin:0 0 12px}'
        // .block for short sections that should stay whole; .rblock for the registers,
        // which run past a page — they paginate per row via "table.reg tr" below
        +'.block{break-inside:avoid;margin-bottom:20px}'
        +'.rblock{margin-bottom:20px}'
        +'.mats{display:flex;gap:48px;align-items:flex-start;flex-wrap:wrap}'
        +'.mtitle{font-size:10px;font-weight:600;color:var(--text);margin:0 0 6px}'
        +'.mwrap{display:flex;align-items:stretch}'
        +'.yax{writing-mode:vertical-lr;transform:rotate(180deg);font-size:8px;font-weight:600;letter-spacing:0.06em;color:var(--muted);align-self:center;padding-right:5px;white-space:nowrap}'
        +'.xax{text-align:center;font-size:8px;font-weight:600;letter-spacing:0.06em;color:var(--muted);margin-top:3px}'
        +'table.mx{border-collapse:collapse}'
        +'table.mx td{width:46px;height:46px;border:1px solid var(--border);padding:2px;vertical-align:top;position:relative}'
        +'table.mx td.axc{border:none;text-align:right;padding:0 8px 0 4px;vertical-align:middle;width:90px;height:auto}'
        +'table.mx td.axb{border:none;text-align:center;height:auto;vertical-align:top;padding-top:4px}'
        +'.axn{font-size:11px;font-weight:600;color:var(--text);line-height:1.2}'
        +'.axl{font-size:8px;color:var(--muted);line-height:1.3}'
        +'.axr{font-size:8px;color:var(--faint);line-height:1.3}'
        +'td.z-s{background:var(--red-bg)}td.z-m{background:var(--amber-bg)}td.z-l{background:var(--green-bg)}'
        +'td.q-g{background:var(--green-bg)}td.q-p{background:var(--purple-bg)}td.q-b{background:var(--blue-bg)}td.q-n{background:var(--surface2)}'
        +'.cs{position:absolute;top:2px;left:3px;font-size:7px;color:var(--faint);font-weight:600}'
        // In flow, not absolute: a cell can hold any number of aspects and the row grows to fit
        +'.rings{display:flex;flex-wrap:wrap;justify-content:center;align-content:center;gap:2px;margin-top:10px}'
        +'.qlbl{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:7px;font-weight:600;opacity:0.55;text-align:center;line-height:1.2}'
        // both matrices have room for two rings side by side in a cell; a cell with more grows, as rows do
        +'table.rmx td,table.omx td{width:74px;height:74px}'
        +'.oring,.rring{display:inline-block;line-height:0;vertical-align:middle}.oring{margin:1px}'
        +'table.reg{width:100%;border-collapse:collapse;margin-bottom:2px}'
        +'table.reg th{background:var(--surface2);color:var(--muted);padding:6px 8px;text-align:left;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;border-bottom:1px solid var(--border)}'
        +'table.reg td{padding:5px 8px;border-bottom:1px solid var(--row-bd);vertical-align:middle;font-size:10px}'
        +'table.reg tr:nth-child(even) td{background:var(--surface2)}'
        +'table.reg tr{break-inside:avoid}'
        +'.ref{font-size:10px;font-weight:500;color:var(--teal);letter-spacing:0.03em;white-space:nowrap}'
        +'.ref.p{color:var(--purple)}'
        +'.chip{display:inline-block;font-size:8px;font-weight:500;letter-spacing:0.05em;text-transform:uppercase;padding:2px 5px;border-radius:3px;border:1px solid;white-space:nowrap;margin:1px}'
        +'.chip.sl{background:var(--slate-bg);color:var(--slate);border-color:var(--slate-bd)}'
        +'.chip.am{background:var(--amber-bg);color:var(--amber);border-color:var(--amber-bd)}'
        +'.chip.pu{background:var(--purple-bg);color:var(--purple);border-color:var(--purple-bd)}'
        +'.sig{display:inline-block;padding:2px 7px;border-radius:3px;font-size:9px;font-weight:600;border:1px solid}'
        +'.sig.s{background:var(--red-bg);color:var(--red);border-color:var(--red-bd)}'
        +'.sig.m{background:var(--amber-bg);color:var(--amber);border-color:var(--amber-bd)}'
        +'.sig.l{background:var(--green-bg);color:var(--green);border-color:var(--green-bd)}'
        +'.area{font-size:9px;color:var(--muted);margin-bottom:2px;letter-spacing:0.02em}'
        +'.benefit{font-size:9px;color:var(--teal);margin-top:2px}'
        +'.num{font-variant-numeric:tabular-nums}'
        +'.dash{color:var(--faint)}'
        +'.fps{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}'
        +'.fp{padding:10px 14px;border-radius:7px;border:1px solid var(--border);background:var(--surface)}'
        +'.fp .l{font-size:9px;color:var(--muted);text-transform:uppercase;letter-spacing:0.07em;font-weight:500}'
        +'.fp .v{font-size:16px;font-weight:600;color:var(--teal-dk);margin-top:2px;font-variant-numeric:tabular-nums}'
        +'.fp.hl{background:var(--teal-bg);border-color:var(--teal-bd)}'
        +'.rfoot{margin-top:20px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;color:var(--faint);font-size:9px;letter-spacing:0.04em}'
        +'.appx{margin-top:34px;padding-top:14px;border-top:2px solid var(--border)}'
        +'.lgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:20px}'
        +'.lbl{font-size:9px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:0.07em;margin:0 0 8px}'
        +'.lrow{display:flex;gap:8px;margin-bottom:6px}'
        +'.lsw{width:13px;height:13px;border-radius:3px;flex-shrink:0;margin-top:1px;border:1.5px solid}'
        +'.ltx{font-size:10px;color:var(--muted);line-height:1.45}'
        +'.ltx strong{font-weight:600}'
        +'.scale{margin-bottom:4px;font-size:10px;line-height:1.45}'
        +'.scale strong{font-weight:600;color:var(--text)}'
        +'.scale span{color:var(--muted)}'
        +'</style></head><body>'
        +'<div class="np"><button class="prim" onclick="window.print()">Print / Save as PDF</button>'
        +'<button class="close" onclick="window.close()">&#215; Close</button>'
        +'<span style="color:var(--muted)">Choose &ldquo;Save as PDF&rdquo; as printer</span></div>'
        +'<div class="rhead">'
        +'<div><div class="pname">'+pName+'</div>'
        +'<div class="pmeta">'
        +(project.projectId?'<strong>ID:</strong> '+esc(project.projectId)+' &nbsp;&middot;&nbsp; ':'')
        +(project.company?'<strong>Company:</strong> '+esc(project.company)+' &nbsp;&middot;&nbsp; ':'')
        +(project.contract?'<strong>Contract:</strong> '+esc(project.contract)+' &nbsp;&middot;&nbsp; ':'')
        +(project.type?'<strong>Type:</strong> '+esc(project.type)+' &nbsp;&middot;&nbsp; ':'')
        +(project.phase?'<strong>Phase:</strong> '+esc(project.phase):'')
        +'</div></div>'
        +'<div class="rtitle"><div class="t1">Environmental Risk Assessment Report</div>'
        +'<div class="t2">'+esc(dateStr)+'</div></div></div>'
        +'<div class="kpis">'
        +'<div class="kpi"><div class="v">'+totalAll+'</div><div class="l">All aspects</div></div>'
        +'<div class="kpi red"><div class="v">'+sigCnt+'</div><div class="l">Significant</div></div>'
        +'<div class="kpi amber"><div class="v">'+actionCnt+'</div><div class="l">Action risks</div></div>'
        +'<div class="kpi purple"><div class="v">'+opps.length+'</div><div class="l">Opportunities</div></div>'
        +'</div>'
        +'<div class="block">'+SEC("Matrices")
        +'<div class="mats">'
        +'<div><p class="mtitle">Environmental Risk Matrix</p>'
        +'<div class="mwrap"><div class="yax">CONSEQUENCE &rarr;</div>'
        +'<div><table class="mx rmx"><tbody>'+rRows+'<tr><td class="axc"></td>'+pHdr+'</tr></tbody></table>'
        +'<div class="xax">PROBABILITY &rarr;</div></div></div></div>'
        +'<div><p class="mtitle">Opportunity Priority Matrix</p>'
        +'<div class="mwrap"><div class="yax">FEASIBILITY &rarr;</div>'
        +'<div><table class="mx omx"><tbody>'+oRows+'<tr><td class="axc"></td>'+eHdr+'</tr></tbody></table>'
        +'<div class="xax">ENVIRONMENTAL VALUE &rarr;</div>'
        +'</div></div></div>'
        +'</div></div>'
        +(fp?'<div class="block">'+SEC("Environmental Budget")+'<div class="fps">'
          +'<div class="fp"><div class="l">MTO</div><div class="v">'+nb3(fp.mtoTotal)+' tCO\u2082e</div></div>'
          +'<div class="fp"><div class="l">MEL</div><div class="v">'+nb3(fp.melTotal)+' tCO\u2082e</div></div>'
          +(Number(fp.manualTotal)?'<div class="fp"><div class="l">Manual</div><div class="v">'+nb3(fp.manualTotal)+' tCO\u2082e</div></div>':'')
          +'<div class="fp hl"><div class="l">Combined</div><div class="v">'+nb3(fp.combined)+' tCO\u2082e</div></div>'
          +'</div></div>':'')
        +'<div class="rblock">'+SEC("Risk Register ("+aspects.length+" aspects)")
        +'<table class="reg"><thead><tr>'
        +'<th style="width:60px">Ref</th>'
        +'<th style="width:78px">Phase</th>'
        +'<th style="width:112px">Category</th>'
        +'<th>Risk</th>'
        +'<th style="width:74px;text-align:center">Abnormal</th>'
        +'<th style="width:98px;text-align:center">Significance</th>'
        +'<th style="width:60px;text-align:center">Status</th>'
        +'</tr></thead><tbody>'+riskRows+'</tbody></table></div>'
        +'<div class="rblock">'+SEC("Opportunity Register ("+opps.length+" opportunities)")
        +'<table class="reg"><thead><tr>'
        +'<th style="width:60px">Ref</th>'
        +'<th style="width:78px">Phase</th>'
        +'<th style="width:150px">Type</th>'
        +'<th>Description</th>'
        +'<th style="width:86px;text-align:center">Priority</th>'
        +'<th style="width:104px;text-align:center">GHG saving</th>'
        +'<th style="width:120px;text-align:center">Materiality</th>'
        +'</tr></thead><tbody>'+oppRows+'</tbody></table></div>'
        +'<div class="rfoot">'
        +'<span>ENV&middot;ASPECTS TOOLKIT &mdash; Environmental Risk Assessment Report</span>'
        +'<span>'+esc(dateStr)+' &nbsp;&middot;&nbsp; '+pName+'</span></div>'
        +'<div class="appx">'
        +SEC("Appendix &mdash; Matrix Legends")
        +'<p class="mtitle" style="margin-bottom:10px">Risk Matrix</p>'
        +'<div class="lgrid">'
        +'<div>'+LBL("Zone key")+zLgnd+'<p class="lbl" style="margin-top:10px">Ring = Significance</p>'+riskLgnd+'<p class="lbl" style="margin-top:10px">Centre = Ref (014 = ASP-014)</p></div><div>'+LBL("Consequence levels")+cLgnd+'</div><div>'+LBL("Probability levels")+pLgnd+'</div></div>'
        +'<p class="mtitle" style="margin-bottom:10px">Opportunity Matrix</p>'
        +'<div class="lgrid">'
        +'<div>'+LBL("Quadrant guide")+oQLgnd+'<p class="lbl" style="margin-top:10px">Ring = Business value</p>'+bizLgnd+'<p class="lbl" style="margin-top:10px">Centre = Ref (009 = OPP-009)</p></div><div>'+LBL("Environmental Value")+eLgnd+'</div><div>'+LBL("Feasibility")+fLgnd+'</div></div></div>'
        +'</body></html>';

      // window.open is called synchronously inside a click handler — browsers allow it
      const blob = new Blob([html], {type:"text/html;charset=utf-8"});
      const url  = URL.createObjectURL(blob);
      const win  = window.open(url, "_blank");
      if (!win) {
        // Popup blocked — download instead
        const a = document.createElement("a");
        a.href = url;
        a.download = (project.name||"report").replace(/[^a-z0-9]/gi,"_").toLowerCase()+"_env_report.html";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      }
      setTimeout(()=>URL.revokeObjectURL(url), 60000);

    } catch(err) {
      console.error("PDF export error:", err);
      alert("PDF export failed:\n"+err.message);
    }
  };

  const importProjectFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);

        // ── Structure validation ───────────────────────────────────────────
        if (!parsed._envToolkitVersion || !parsed.project ||
            typeof parsed.project !== "object" || Array.isArray(parsed.project)) {
          alert("Invalid file — this does not look like an exported ENV·ASPECTS project file.");
          return;
        }

        const src = parsed.project;

        // ── Sanitise every field we'll consume ────────────────────────────
        const ensureArr = (v) => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [];
        // Bulk changes stored as nested change-log items are put back (see repairNestedChangelog).
        const repairedLog = repairNestedChangelog(ensureArr(src.changelog));

        const imported = {
          // Safe spread of primitive / object fields
          ...src,
          // Slot identity stays the same
          id: project.id,
          _importedAt: new Date().toISOString(),
          // Arrays — coerce to [] if missing or wrong type
          aspects:           ensureArr(src.aspects),
          opportunities:     ensureArr(src.opportunities),
          changelog:         repairedLog.log,
          wasteRows:         Array.isArray(src.wasteRows)         ? src.wasteRows         : undefined,
          attendeeSessions:  ensureArr(src.attendeeSessions),
          // Objects — coerce to {} if missing or wrong type
          footprintCorOverrides: (src.footprintCorOverrides && typeof src.footprintCorOverrides === "object"
            && !Array.isArray(src.footprintCorOverrides)) ? src.footprintCorOverrides : {},
          screeningSkips: (src.screeningSkips && typeof src.screeningSkips === "object"
            && !Array.isArray(src.screeningSkips)) ? src.screeningSkips : {},
          legalRefNotes: (src.legalRefNotes && typeof src.legalRefNotes === "object"
            && !Array.isArray(src.legalRefNotes)) ? src.legalRefNotes : {},
          batAssessments: (src.batAssessments && typeof src.batAssessments === "object"
            && !Array.isArray(src.batAssessments)) ? src.batAssessments : {},
          batFlags: (src.batFlags && typeof src.batFlags === "object"
            && !Array.isArray(src.batFlags)) ? src.batFlags : {},
          footprintMeta: Array.isArray(src.footprintMeta) ? src.footprintMeta : [],
          // Itemised dashboard budget — normalised (ids, source, numbers, strings) so a
          // hand-built or older file can't crash the dashboard or make one edit hit
          // several rows. Absent stays undefined so an older file's single
          // footprintSummary is still shown (fpEntriesOf converts it).
          footprintEntries: Array.isArray(src.footprintEntries) ? fpNormEntries(src.footprintEntries) : undefined,
          // Footprint result — strip row arrays (they're large and session-only)
          footprint: src.footprint ? stripForSave(src.footprint) : null,
        };

        // footprintSummary is derived from the entries: keep them consistent so the
        // portfolio overview and PDF are right straight after an import.
        if (imported.footprintEntries && imported.footprintEntries.length) imported.footprintSummary = fpSummaryFromEntries(imported.footprintEntries);
        else if (Array.isArray(src.footprintEntries)) delete imported.footprintSummary;

        onChange(imported);
        notify(
          `Project "${imported.name || "Untitled"}" imported — ` +
          `${imported.aspects.length} risks · ${imported.opportunities.length} opportunities` +
          (repairedLog.recovered ? ` · change log repaired (${repairedLog.recovered} hidden bulk change${repairedLog.recovered!==1?"s":""} restored)` : "")
        );
      } catch (err) {
        alert("Could not read file:\n" + err.message + "\n\nMake sure it is a valid .envproject JSON file.");
      }
    };
    reader.readAsText(file);
  };

  const changelog = project.changelog || [];
  const nextRef = (arr, pfx) => {
    const max = arr.reduce((m,x)=>Math.max(m, parseInt(String(x.ref||"").split("-").pop(),10)||0), 0);
    return pfx+"-"+String(max+1).padStart(3,"0");
  };

  const logChange = (action, detail, fields) => {
    const entry = { id:Date.now().toString(), ts:new Date().toISOString(), action, detail, fields:fields||[] };
    return [...(project.changelog||[]), entry];
  };

  // noteEdits = legal-reference notes changed in the form ({ "<itemId>#<citationIdx>": text }).
  // They live on the project (shared with Screening → Legal references), so they are saved here in
  // the same update as the aspect.
  const saveAspect = (a, noteEdits) => {
    const isEdit = !!a.id;
    const now = new Date().toISOString();
    const withTs = isEdit ? {...a, updatedAt:now}
                          : {...a, createdAt:now, updatedAt:now};
    const updated = isEdit ? aspects.map(x=>x.id===a.id?withTs:x)
                           : [...aspects,{...withTs,id:Date.now().toString(),ref:nextRef(aspects,"ASP")}];
    const ref = isEdit ? a.ref : nextRef(aspects,"ASP");
    const cp = x => (x.severity && x.probability) ? `C${x.severity}×P${x.probability}` : "not scored";
    const oldNotes = project.legalRefNotes || {};
    const changedNotes = Object.entries(noteEdits||{}).filter(([k,v]) => (oldNotes[k]||"") !== (v||""));
    const aspFields = isEdit ? (() => {
      const prev = aspects.find(x=>x.id===a.id)||{};
      const f = [];
      const d = (k,pv,nv,fmt) => { if(pv!==nv) f.push({k,from:(fmt?fmt(pv):pv)||"—",to:(fmt?fmt(nv):nv)||"—"}); };
      d("Aspect",    prev.aspect,    withTs.aspect,    v=>v&&v.slice(0,60));
      d("Phase",     prev.phase,     withTs.phase);
      d("Area",      prev.area,      withTs.area,      v=>v&&v.slice(0,40));
      d("Activity",  prev.activity,  withTs.activity,  v=>v&&v.slice(0,40));
      d("Impact",    prev.impact,    withTs.impact,    v=>v&&v.slice(0,60));
      d("Condition", prev.condition, withTs.condition);
      if(prev.severity!==withTs.severity||prev.probability!==withTs.probability)
        f.push({k:"Risk score",from:cp(prev),to:cp(withTs)});
      d("Status",          prev.status,         withTs.status);
      // older records may lack these fields entirely; missing and empty are the same "not set"
      d("Legal requirement", prev.legalThreshold||"", withTs.legalThreshold||"");
      d("Client/stakeholder requirement", prev.stakeholderConcern||"", withTs.stakeholderConcern||"");
      d("Reference", prev.legalRefExtra||"", withTs.legalRefExtra||"", v=>v&&v.slice(0,50));
      d("Control",  prev.control,  withTs.control,  v=>v&&v.slice(0,50));
      d("Owner",    prev.owner,    withTs.owner);
      changedNotes.forEach(([k,v]) => f.push({k:"Legal note",from:(oldNotes[k]||"").slice(0,50)||"—",to:(v||"").slice(0,50)||"—"}));
      return f;
    })() : [
      {k:"Aspect",    v:(withTs.aspect||"").slice(0,80)},
      {k:"Phase",     v:withTs.phase},
      {k:"Area",      v:withTs.area},
      {k:"Condition", v:withTs.condition},
      {k:"Risk score", v:cp(withTs)},
      ...changedNotes.map(([,v]) => ({k:"Legal note", v:(v||"").slice(0,50)})),
    ];
    onChange({ ...project, aspects:updated,
               ...(changedNotes.length ? { legalRefNotes:{ ...oldNotes, ...Object.fromEntries(changedNotes) } } : {}),
               changelog:logChange(isEdit?"Edited aspect":"Added aspect",
                 `${ref} — ${(withTs.aspect||"").slice(0,60)}`, aspFields) });
    setEditAspect(null);
  };
  const saveOpp = o => {
    const isEdit = !!o.id;
    const now = new Date().toISOString();
    const withTs = isEdit ? {...o, updatedAt:now}
                          : {...o, createdAt:now, updatedAt:now};
    const updated = isEdit ? opps.map(x=>x.id===o.id?withTs:x)
                           : [...opps,{...withTs,id:Date.now().toString(),ref:nextRef(opps,"OPP")}];
    const ref = isEdit ? o.ref : nextRef(opps,"OPP");
    const oppFields = isEdit ? (() => {
      const prev = opps.find(x=>x.id===o.id)||{};
      const f = [];
      const d = (k,pv,nv,fmt) => { if(pv!==nv) f.push({k,from:(fmt?fmt(pv):pv)||"—",to:(fmt?fmt(nv):nv)||"—"}); };
      d("Type",        prev.type,        withTs.type,        v=>v&&v.slice(0,50));
      d("Description", prev.description, withTs.description, v=>v&&v.slice(0,60));
      d("Materiality", prev.materiality, withTs.materiality);
      d("Phase",       prev.phase||"",   withTs.phase||"");
      if(prev.envValue!==withTs.envValue||prev.bizValue!==withTs.bizValue||prev.feasibility!==withTs.feasibility)
        f.push({k:"Score",from:`${calcOppScore(prev)||"not scored"}`,to:`${calcOppScore(withTs)||"not scored"}`});
      d("Status", prev.status, withTs.status);
      d("Owner",  prev.owner,  withTs.owner);
      const pGhg=(prev.ghgPhases||[]).length, nGhg=(withTs.ghgPhases||[]).length;
      if(pGhg!==nGhg) f.push({k:"GHG phases",from:String(pGhg),to:String(nGhg)});
      const pQual=(prev.qualPhases||[]).length, nQual=(withTs.qualPhases||[]).length;
      if(pQual!==nQual) f.push({k:"Qual phases",from:String(pQual),to:String(nQual)});
      // GHG saving change
      const pSav=calcGhgTotal(prev), nSav=calcGhgTotal(withTs);
      if(pSav!==nSav) f.push({k:"GHG saving",
        from:pSav?(pSav>=1000?(pSav/1000).toFixed(1)+"t":pSav.toFixed(0)+"kg")+" CO₂e":"—",
        to:  nSav?(nSav>=1000?(nSav/1000).toFixed(1)+"t":nSav.toFixed(0)+"kg")+" CO₂e":"—"});
      return f;
    })() : [
      {k:"Type",        v:(withTs.type||"").slice(0,60)},
      {k:"Description", v:(withTs.description||"").slice(0,80)},
      {k:"Phase",       v:withTs.phase||""},
      {k:"Score",       v:calcOppScore(withTs) ? `Env${withTs.envValue}×Biz${withTs.bizValue}×Feas${withTs.feasibility}=${calcOppScore(withTs)}` : "not scored"},
    ];
    onChange({ ...project, opportunities:updated,
               changelog:logChange(isEdit?"Edited opportunity":"Added opportunity",
                 `${ref} — ${(withTs.type||withTs.description||"").slice(0,60)}`, oppFields) });
    setEditOpp(null);
  };
  const deleteAspect = (a) => {
    if (!window.confirm(`Delete aspect ${a.ref||""}${a.aspect ? " — \""+a.aspect.slice(0,50)+"\"" : ""}?

This cannot be undone.`)) return;
    onChange({ ...project, aspects:aspects.filter(x=>x.id!==a.id),
               changelog:logChange("Deleted aspect", `${a.ref} — ${(a.aspect||"").slice(0,60)}`,[{k:"Phase",v:a.phase},{k:"Area",v:a.area},{k:"Significance",v:calcSig(a)||"—"}]) });
  };
  const deleteOpp = (o) => {
    if (!window.confirm(`Delete opportunity ${o.ref||""}${(o.type||o.description) ? " — \""+((o.type||o.description)||"").slice(0,50)+"\"" : ""}?

This cannot be undone.`)) return;
    onChange({ ...project, opportunities:opps.filter(x=>x.id!==o.id),
               changelog:logChange("Deleted opportunity", `${o.ref} — ${(o.type||o.description||"").slice(0,60)}`,[{k:"Score",v:String(calcOppScore(o))}]) });
  };

  const bulkDeleteAspects = () => {
    if (!window.confirm(`Delete ${selectedAsp.size} selected aspect${selectedAsp.size!==1?"s":""}?

This cannot be undone.`)) return;
    const kept = aspects.filter(a=>!selectedAsp.has(a.id));
    onChange({ ...project, aspects:kept,
               changelog:logChange("Bulk deleted aspects", selectedAsp.size+" aspect(s) removed",[{k:"Refs",v:aspects.filter(a=>selectedAsp.has(a.id)).map(a=>a.ref).join(", ")}]) });
    setSelectedAsp(new Set());
  };
  // An Action risk needs what the form asks for (aspectMissing), so bulk "Action" leaves out the
  // selected risks that lack any of it and names them. logChange returns the whole updated log.
  const bulkSetAspStatus = (status) => {
    const chosen  = aspects.filter(a => selectedAsp.has(a.id));
    const blocked = status === "Action" ? chosen.filter(a => aspectIncomplete({ ...a, status })) : [];
    const changed = chosen.filter(a => !blocked.includes(a));
    if (changed.length) {
      const ids = new Set(changed.map(a => a.id));
      onChange({ ...project, aspects:aspects.map(a => ids.has(a.id) ? { ...a, status } : a),
                 changelog:logChange("Bulk updated status", `${changed.length} aspect(s) → ${status}`,[{k:"Refs",v:changed.map(a=>a.ref).join(", ")}]) });
    }
    if (blocked.length) notify("Not set to Action (required fields missing): " + blocked.map(a=>a.ref).join(", "));
    setSelectedAsp(new Set());
  };
  const bulkDeleteOpps = () => {
    if (!window.confirm(`Delete ${selectedOpp.size} selected opportunit${selectedOpp.size!==1?"ies":"y"}?

This cannot be undone.`)) return;
    const kept = opps.filter(o=>!selectedOpp.has(o.id));
    onChange({ ...project, opportunities:kept,
               changelog:logChange("Bulk deleted opportunities", selectedOpp.size+" opportunity(s) removed",[{k:"Refs",v:opps.filter(o=>selectedOpp.has(o.id)).map(o=>o.ref).join(", ")}]) });
    setSelectedOpp(new Set());
  };
  const bulkSetOppStatus = (status) => {
    const updated = opps.map(o => selectedOpp.has(o.id) ? { ...o, status } : o);
    const log  = logChange("Bulk updated opp status", `${selectedOpp.size} opportunity(s) → ${status}`,[{k:"Refs",v:opps.filter(o=>selectedOpp.has(o.id)).map(o=>o.ref).join(", ")}]);
    onChange({ ...project, opportunities:updated, changelog:[...(project.changelog||[]), log] });
    setSelectedOpp(new Set());
  };
  const toggleSelAsp = (id) => setSelectedAsp(prev => { const s=new Set(prev); s.has(id)?s.delete(id):s.add(id); return s; });
  const toggleSelOpp = (id) => setSelectedOpp(prev => { const s=new Set(prev); s.has(id)?s.delete(id):s.add(id); return s; });
  const toggleAllAsp = (rows) => setSelectedAsp(prev => prev.size===rows.length ? new Set() : new Set(rows.map(a=>a.id)));
  const toggleAllOpp = (rows) => setSelectedOpp(prev => prev.size===rows.length ? new Set() : new Set(rows.map(o=>o.id)));

  const sigCount   = aspects.filter(a=>calcSig(a)==="SIGNIFICANT").length;
  const watchCount = aspects.filter(a=>calcSig(a)==="MEDIUM").length;
  const lowCount   = aspects.filter(a=>calcSig(a)==="Low").length;
  const totalGhgSaving = opps.reduce((s,o)=>{ const g=calcGhgTotal(o); return s+(g||0); }, 0);
  const fmtGhg = kg => kg>=1000?(kg/1000).toLocaleString("nb-NO",{maximumFractionDigits:1})+" t CO₂e":kg>0?kg.toLocaleString("nb-NO",{maximumFractionDigits:0})+" kg CO₂e":"—";
  const statusCounts = STATUSES.reduce((acc,s) => {
    acc[s] = aspects.filter(a=>a.status===s).length; return acc;
  }, {});
  const statusColors = { "Action":T.redBd, "Info":T.slateBd };
  const statusBg    = { "Action":T.redBg, "Info":T.slateBg };

  // Dashboard filter drives which aspects show
  const dashAspects = dashFilter==="all"     ? aspects
                    : dashFilter==="sig"     ? aspects.filter(a=>calcSig(a)==="SIGNIFICANT")
                    : dashFilter==="watch"   ? aspects.filter(a=>calcSig(a)==="MEDIUM")
                    : dashFilter==="low"     ? aspects.filter(a=>calcSig(a)==="Low")
                    : dashFilter==="action"  ? aspects.filter(a=>a.status==="Action")
                    : aspects;

  const filteredAspects = (() => {
    // "Not scored" lists every aspect still missing a consequence or probability, including one that a
    // legal or client/stakeholder requirement already makes SIGNIFICANT (it shows under both filters)
    let r = aspFilter==="All"        ? aspects
          : aspFilter==="Not scored" ? aspects.filter(a=>!isAspectScored(a))
          :                            aspects.filter(a=>calcSig(a)===aspFilter);
    if (aspSort.col) r=[...r].sort((a,b)=>{ let va,vb;
      if(aspSort.col==="score"){va=calcScore(a)||0;vb=calcScore(b)||0;}
      else if(aspSort.col==="sig"){const o={"SIGNIFICANT":0,"MEDIUM":1,"Low":2};va=o[calcSig(a)]??3;vb=o[calcSig(b)]??3;}
      else if(aspSort.col==="category"){va=CAT_SHORT[getCategoryLabel(a)]||(getCategoryLabel(a)||"").replace(/^[0-9]+\. */,"");vb=CAT_SHORT[getCategoryLabel(b)]||(getCategoryLabel(b)||"").replace(/^[0-9]+\. */,"");}
      else{va=(a[aspSort.col]||"").toLowerCase();vb=(b[aspSort.col]||"").toLowerCase();}
      return aspSort.dir==="asc"?(va<vb?-1:va>vb?1:0):(va>vb?-1:va<vb?1:0); });
    return r;
  })();
  const sortedDashAspects = (() => {
    if (!aspSort.col) return dashAspects;
    return [...dashAspects].sort((a,b)=>{ let va,vb;
      if(aspSort.col==="score"){va=calcScore(a)||0;vb=calcScore(b)||0;}
      else if(aspSort.col==="sig"){const o={"SIGNIFICANT":0,"MEDIUM":1,"Low":2};va=o[calcSig(a)]??3;vb=o[calcSig(b)]??3;}
      else if(aspSort.col==="category"){va=CAT_SHORT[getCategoryLabel(a)]||(getCategoryLabel(a)||"").replace(/^[0-9]+\. */,"");vb=CAT_SHORT[getCategoryLabel(b)]||(getCategoryLabel(b)||"").replace(/^[0-9]+\. */,"");}
      else{va=(a[aspSort.col]||"").toLowerCase();vb=(b[aspSort.col]||"").toLowerCase();}
      return aspSort.dir==="asc"?(va<vb?-1:va>vb?1:0):(va>vb?-1:va<vb?1:0); });
  })();

  const filteredOpps = (() => {
    let r = opps;
    if (oppSort.col) r=[...r].sort((a,b)=>{ let va,vb;
      if(oppSort.col==="score"){va=calcOppScore(a);vb=calcOppScore(b);}
      else if(oppSort.col==="priority"){va=oppQuadrant(a).rank;vb=oppQuadrant(b).rank;}
      else if(oppSort.col==="ghgSaving"){va=calcGhgTotal(a)||0;vb=calcGhgTotal(b)||0;}
      else{va=(a[oppSort.col]||"").toLowerCase();vb=(b[oppSort.col]||"").toLowerCase();}
      return oppSort.dir==="asc"?(va<vb?-1:va>vb?1:0):(va>vb?-1:va<vb?1:0); });
    return r;
  })();

  // ── Project header: what the project is on the left, its deliverable on the right. Shown on every
  // step and while an entry is edited ──
  const headerMeta = [project.projectId, project.company, project.type, project.phase].filter(Boolean).join(" · ");
  const projectHeader = (
    <div style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 16px 8px", background:T.surface, flexShrink:0 }}>
      <div style={{ flex:1, minWidth:0 }}>
        <h1 style={{ fontSize:17, fontWeight:600, margin:0, fontFamily:T.sans, color:T.text,
                     whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
          {project.name || <span style={{ color:T.muted, fontStyle:"italic" }}>Unnamed project</span>}
        </h1>
        {headerMeta && (
          <p style={{ margin:"2px 0 0", fontSize:11, color:T.muted, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
            {headerMeta}
          </p>
        )}
      </div>
      <Btn onClick={exportPDF}>Export PDF report</Btn>
    </div>
  );

  // An entry form fills the project area under the header and scrolls on its own, so its save row can
  // stay in view. The step tabs give way to the form's own Back / Cancel / Save while it is open.
  const formBox = { flex:1, minHeight:0, overflow:"auto", background:T.bg };
  const formFrame = { flex:1, minHeight:0, display:"flex", flexDirection:"column", background:T.bg };
  const formHeader = <div style={{ borderBottom:"1px solid "+T.border, flexShrink:0 }}>{projectHeader}</div>;
  if (editAspect !== null) return (
    <div style={formFrame}>
      {formHeader}
      <div data-scrollbox="" style={formBox}>
        <AspectForm aspect={editAspect} legalNotes={project.legalRefNotes} onSave={saveAspect} onCancel={()=>setEditAspect(null)}/>
      </div>
    </div>
  );
  if (editOpp !== null) return (
    <div style={formFrame}>
      {formHeader}
      <div data-scrollbox="" style={formBox}>
        <OppForm opp={editOpp} onSave={saveOpp} onCancel={()=>setEditOpp(null)}/>
      </div>
    </div>
  );

  const StatCard = ({ label, value, bg, color, border, filterId }) => {
    const active = dashFilter === filterId;
    return (
      <div {...clickable(() => { if (filterId==="opps") { setTab("opportunities"); return; }
        setDashFilter(dashFilter===filterId?"all":filterId); }, label+": "+value)}
        aria-pressed={filterId==="opps" ? undefined : active}
        style={{ background:bg||T.surface, borderRadius:7, padding:"12px 14px",
                 border: active ? "2px solid "+color : "1px solid "+(border||T.border),
                 cursor:"pointer", transition:"all 0.15s",
                 boxShadow: active ? "0 0 0 1px "+(color||T.teal) : "none" }}>
        <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:color||T.muted, margin:"0 0 6px",
                    letterSpacing:"0.08em", textTransform:"uppercase" }}>{label}</p>
        <p style={{ fontFamily:T.mono, fontSize:22, fontWeight:500, margin:0,
                    color:color||T.text, lineHeight:1 }}>{value}</p>
      </div>
    );
  };

  // Colour helper for rows
  const rowColor = (item) => item._color ? (COLOR_MAP[item._color]||COLOR_MAP.gray) : null;
  const getCategoryLabel = riskCategoryOf;
  const CAT_SHORT = {
    "1. Emission to Air":                            "Emission to Air",
    "2. Discharge to Water & Marine Environment":    "Water & Marine",
    "3. Waste, Materials & Chemicals":               "Waste & Chemicals",
    "4. Land, Soil & Contamination":                 "Land & Soil",
    "5. Ecology & Biodiversity":                     "Ecology",
    "6. Community, Heritage and Landscape":          "Community",
    "7. Abnormal Condition and Emergency Response":  "Abnormal / Emergency",
  };
  // Date display helper
  const fmtDate = iso => iso ? new Date(iso).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "—";

  // Shared aspect table renderer
  const BulkBar = ({ count, onDelete, onStatusChange, statusOptions, accentColor, accentBg, accentBd }) => (
    <div style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 14px",
                  background:accentBg, border:"1px solid "+accentBd,
                  borderRadius:"8px 8px 0 0", borderBottom:"none" }}>
      <span style={{ fontSize:12, fontWeight:500, color:accentColor }}>{count} selected</span>
      <select onChange={e=>{ if(e.target.value){ onStatusChange(e.target.value); e.target.value=""; }}}
        style={{ fontSize:11, padding:"3px 8px", borderRadius:4, border:"1px solid "+accentBd,
                 background:"transparent", color:accentColor, cursor:"pointer" }}
        defaultValue="">
        <option value="" disabled>Set status...</option>
        {statusOptions.map(s=><option key={s} value={s}>{s}</option>)}
      </select>
      <button onClick={onDelete}
        style={{ fontSize:11, padding:"4px 10px", borderRadius:4, border:"1px solid "+T.redBd,
                 background:T.redBg, color:T.red, cursor:"pointer", fontFamily:T.sans, fontWeight:500 }}>
        Delete selected
      </button>
      <button onClick={()=> onStatusChange(null)}
        style={{ fontSize:11, padding:"4px 8px", borderRadius:4, border:"none",
                 background:"transparent", color:accentColor, cursor:"pointer", marginLeft:"auto" }}>
        Clear ×
      </button>
    </div>
  );

  const STH = ({ col, label }) => {
    const active = aspSort.col === col;
    return (
      <th onClick={()=>setAspSort(p=>({col, dir:p.col===col&&p.dir==="asc"?"desc":"asc"}))}
        style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data,
                 color:active?T.teal:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap",
                 letterSpacing:"0.07em", textTransform:"uppercase", cursor:"pointer", userSelect:"none",
                 background:active?T.tealBg:undefined }}>
        <span style={{ display:"flex", alignItems:"center", gap:3 }}>
          {label}
          <span style={{ fontSize:10, opacity:active?1:0.35 }}>{active?(aspSort.dir==="asc"?"↑":"↓"):"↕"}</span>
        </span>
      </th>
    );
  };
  const PlainTH = ({ children }) => (
    <th style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data,
                 color:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap",
                 letterSpacing:"0.07em", textTransform:"uppercase" }}>{children}</th>
  );
  const AspectTable = ({ rows, onEdit, onDelete: onDel, selection, onToggle, onToggleAll }) => (
    <div style={{ overflowX:"auto", borderRadius:8, border:"1px solid "+T.border, background:T.surface }}>
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, fontFamily:T.sans }}>
        <thead><tr>
          <th style={{ padding:"8px 8px 8px 12px", borderBottom:"1px solid "+T.border, width:32 }}>
            <label className="hit" style={{ display:"inline-flex", cursor:"pointer" }}>
              <input type="checkbox"
                checked={rows.length>0 && rows.every(a=>selection&&selection.has(a.id))}
                onChange={()=>onToggleAll&&onToggleAll(rows)}
                style={{ cursor:"pointer", width:16, height:16, accentColor:T.teal }}/>
            </label>
          </th>
          <PlainTH>Ref</PlainTH>
          <STH col="phase" label="Phase"/>
          <STH col="category" label="Category"/>
          <STH col="aspect" label="Aspect"/>
          <PlainTH>Abnormal</PlainTH>
          <STH col="score" label="Risk score"/>
          <STH col="sig" label="Significance"/>
          <STH col="status" label="Status"/>
          <STH col="createdAt" label="Created"/>
          <STH col="updatedAt" label="Modified"/>
          <PlainTH></PlainTH>
        </tr></thead>
        <tbody>
          {rows.map((a) => {
            const score  = calcScore(a);
            const sig    = calcSig(a);
            const rc     = rowColor(a);
            const leftBd = rc ? "3px solid "+rc.head : "3px solid transparent";
            return (
              <tr key={a.id} style={{ borderBottom:"1px solid "+T.rowBd, borderLeft:leftBd,
                                 background: selection&&selection.has(a.id) ? T.tealBg : undefined }}>
                <td style={{ padding:"9px 8px 9px 12px" }}>
                  <label className="hit" style={{ display:"inline-flex", cursor:"pointer" }}>
                    <input type="checkbox" checked={!!(selection&&selection.has(a.id))}
                      onChange={()=>onToggle&&onToggle(a.id)}
                      style={{ cursor:"pointer", width:16, height:16, accentColor:T.teal }}/>
                  </label>
                </td>
                <td style={{ padding:"9px 12px" }}>
                  <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:500, color:T.teal }}>{a.ref}</span>
                </td>
                <td style={{ padding:"9px 12px", minWidth:60 }}><PhaseAbbrChips value={a.phase}/></td>
                <td style={{ padding:"9px 12px", minWidth:80, maxWidth:150 }}>
                  {(() => {
                    const cat = getCategoryLabel(a);
                    const rc2 = rowColor(a);
                    if (!cat) return <span style={{ color:T.faint }}>—</span>;
                    const shortCat = CAT_SHORT[cat] || cat.replace(/^[0-9]+\. */, "");
                    return <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 7px", borderRadius:3,
                      background: rc2 ? rc2.bg : T.slateBg, color: rc2 ? rc2.head : T.slate,
                      border: "1px solid " + (rc2 ? rc2.border : T.border),
                      display:"inline", whiteSpace:"normal", lineHeight:1.4, wordBreak:"break-word"
                    }}>{shortCat}</span>;
                  })()}
                </td>
                <td style={{ padding:"9px 12px", minWidth:140, maxWidth:220 }}>
                  {a.area && <div style={{ fontFamily:T.mono, fontSize:10, color: rc ? rc.text : T.muted,
                    marginBottom:2 }}>{a.area}</div>}
                  <div style={{ fontWeight:500, color: rc ? rc.head : T.text,
                    whiteSpace:"normal", wordBreak:"break-word", lineHeight:1.35 }}
                    title={a.aspect}>{a.aspect||"—"}</div>
                </td>
                <td style={{ padding:"9px 12px" }}>
                  {a.isAbnormal && (
                    <div>
                      <span style={{ fontFamily:"var(--mono,monospace)", fontSize:TYPE.data, padding:"2px 6px", borderRadius:3,
                        background:"var(--amber-bg)", color:"var(--amber)", border:"1px solid var(--amber-bd)",
                        display:"inline-block", marginBottom:2 }}>Abnormal</span>
                      {a.abnormalType && <div style={{ fontFamily:"var(--mono,monospace)", fontSize:TYPE.data, color:"var(--muted)", marginTop:2 }}>{a.abnormalType}</div>}
                      {a.abnormalDesc && <div style={{ fontSize:TYPE.data, color:"var(--muted)", marginTop:1, maxWidth:140, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={a.abnormalDesc}>{a.abnormalDesc}</div>}
                    </div>
                  )}
                </td>
                <td style={{ padding:"9px 12px", textAlign:"center" }}>
                  {score !== null
                    ? <span style={{ fontFamily:T.mono, fontWeight:700, fontSize:13,
                        color: sig==="SIGNIFICANT" ? T.red : sig==="MEDIUM" ? T.amber : T.green }}>{score}</span>
                    : <span style={{ color:T.faint }}>—</span>}
                </td>
                <td style={{ padding:"9px 12px" }}>{sig?<span style={sigStyle(sig)}>{sig}</span>:<NotScored/>}</td>
                <td style={{ padding:"9px 12px" }}>
                  <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 6px", borderRadius:3, background:T.slateBg, color:T.slate }}>{a.status}</span>
                </td>
                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <span style={{ fontFamily:T.mono, fontSize:10, color:T.muted }}>{fmtDate(a.createdAt)}</span>
                </td>
                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <span style={{ fontFamily:T.mono, fontSize:10, color:T.muted }}>{fmtDate(a.updatedAt||a.createdAt)}</span>
                </td>
                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <Btn size="sm" onClick={()=>onEdit(a)}>Edit</Btn>{" "}
                  <Btn size="sm" variant="danger" onClick={()=>onDel(a)}>×</Btn>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // Shared opp table renderer
  const OSTH = ({ col, label }) => {
    const active = oppSort.col === col;
    return (
      <th onClick={()=>setOppSort(p=>({col, dir:p.col===col&&p.dir==="asc"?"desc":"asc"}))}
        style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data,
                 color:active?T.purple:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap",
                 letterSpacing:"0.07em", textTransform:"uppercase", cursor:"pointer", userSelect:"none",
                 background:active?T.purpleBg:undefined }}>
        <span style={{ display:"flex", alignItems:"center", gap:3 }}>
          {label}
          <span style={{ fontSize:10, opacity:active?1:0.35 }}>{active?(oppSort.dir==="asc"?"↑":"↓"):"↕"}</span>
        </span>
      </th>
    );
  };
  const OppTable = ({ rows, onEdit, onDelete: onDel, selection, onToggle, onToggleAll }) => (
    <div style={{ overflowX:"auto", borderRadius:8, border:"1px solid "+T.border, background:T.surface }}>
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, fontFamily:T.sans }}>
        <thead><tr>
          <th style={{ padding:"8px 8px 8px 12px", borderBottom:"1px solid "+T.border, width:32 }}>
            <label className="hit" style={{ display:"inline-flex", cursor:"pointer" }}>
              <input type="checkbox"
                checked={rows.length>0 && rows.every(o=>selection&&selection.has(o.id))}
                onChange={()=>onToggleAll&&onToggleAll(rows)}
                style={{ cursor:"pointer", width:16, height:16, accentColor:T.teal }}/>
            </label>
          </th>
          <th style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data, color:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap", letterSpacing:"0.07em", textTransform:"uppercase" }}>Ref</th>
          <OSTH col="phase" label="Phase"/>
          <OSTH col="type" label="Type"/>
          <OSTH col="description" label="Description"/>
          <OSTH col="score" label="Score"/>
          <OSTH col="priority" label="Priority"/>
          <OSTH col="ghgSaving" label="GHG saving"/>
          <th style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data, color:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap", letterSpacing:"0.07em", textTransform:"uppercase" }}>Materiality</th>
          <OSTH col="createdAt" label="Created"/>
          <OSTH col="updatedAt" label="Modified"/>
          <th style={{ padding:"8px 12px", textAlign:"left", fontFamily:T.mono, fontWeight:500, fontSize:TYPE.data, color:T.muted, borderBottom:"1px solid "+T.border, whiteSpace:"nowrap", letterSpacing:"0.07em", textTransform:"uppercase" }}></th>
        </tr></thead>
        <tbody>
          {rows.map((o) => {
            const score  = calcOppScore(o);
            const sc     = oppQuadrant(o);
            const matC   = o.materiality&&o.materiality.startsWith("Inside")?{bg:T.tealBg,c:T.teal}:o.materiality&&o.materiality.startsWith("Outside")?{bg:T.blueBg,c:T.blue}:{bg:T.purpleBg,c:T.purple};
            const rc     = rowColor(o);
            const leftBd = rc ? "3px solid "+rc.head : "3px solid transparent";
            return (
              <tr key={o.id} style={{ borderBottom:"1px solid "+T.rowBd, borderLeft:leftBd,
                                 background: selection&&selection.has(o.id) ? T.purpleBg : undefined }}>
                <td style={{ padding:"9px 8px 9px 12px" }}>
                  <label className="hit" style={{ display:"inline-flex", cursor:"pointer" }}>
                    <input type="checkbox" checked={!!(selection&&selection.has(o.id))}
                      onChange={()=>onToggle&&onToggle(o.id)}
                      style={{ cursor:"pointer", width:16, height:16, accentColor:T.teal }}/>
                  </label>
                </td>
                <td style={{ padding:"9px 12px" }}><span style={{ fontFamily:T.mono, fontSize:10, fontWeight:500, color:T.purple }}>{o.ref}</span></td>
                <td style={{ padding:"9px 12px", minWidth:60 }}><PhaseAbbrChips value={o.phase}/></td>
                <td style={{ padding:"9px 12px", minWidth:80, maxWidth:140 }}>
                  {o.type
                    ? <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 7px", borderRadius:3,
                        background:rc?rc.bg:T.purpleBg, color:rc?rc.head:T.purple,
                        border:"1px solid "+(rc?rc.border:T.purpleBd),
                        display:"inline", whiteSpace:"normal", lineHeight:1.4, wordBreak:"break-word" }}>
                        {o.type}
                      </span>
                    : <span style={{ color:T.faint }}>—</span>}
                </td>
                <td style={{ padding:"9px 12px", minWidth:140, maxWidth:260 }}>
                  <div style={{ fontWeight:500, color: rc ? rc.head : T.text,
                    whiteSpace:"normal", wordBreak:"break-word", lineHeight:1.35 }}>{o.description||"—"}</div>
                  {o.envBenefit && <div style={{ fontSize:11, color: rc ? rc.text : T.teal,
                    whiteSpace:"normal", wordBreak:"break-word" }}>Env: {o.envBenefit}</div>}
                </td>

                <td style={{ padding:"9px 12px", textAlign:"center" }}><span style={{ fontFamily:T.mono, fontWeight:500, fontSize:13, color:T.text }}>{score>0?score:"—"}</span></td>
                {/* Priority needs only the matrix axes, so a missing business value does not hide it */}
                <td style={{ padding:"9px 12px" }}>{sc.rank>=0?<span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 7px", borderRadius:3, background:sc.bg, color:sc.c, border:"1px solid "+sc.bd }}>{sc.label}</span>:<NotScored/>}</td>
                <td style={{ padding:"9px 12px" }}>{(() => { const g=calcGhgTotal(o); return g ? <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:600, color:T.teal }}>{g>=1000?(g/1000).toLocaleString("nb-NO",{maximumFractionDigits:2})+" t":g.toLocaleString("nb-NO",{maximumFractionDigits:0})+" kg"} CO₂e</span> : <span style={{ color:T.faint }}>—</span>; })()}</td>
                <td style={{ padding:"9px 12px" }}>{o.materiality?<span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 6px", borderRadius:3, background:matC.bg, color:matC.c }}>{o.materiality.split(" (")[0]}</span>:<span style={{ color:T.faint }}>—</span>}</td>

                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <span style={{ fontFamily:T.mono, fontSize:10, color:T.muted }}>{fmtDate(o.createdAt)}</span>
                </td>
                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <span style={{ fontFamily:T.mono, fontSize:10, color:T.muted }}>{fmtDate(o.updatedAt||o.createdAt)}</span>
                </td>
                <td style={{ padding:"9px 12px", whiteSpace:"nowrap" }}>
                  <Btn size="sm" onClick={()=>onEdit(o)}>Edit</Btn>{" "}
                  <Btn size="sm" variant="danger" onClick={()=>onDel(o)}>×</Btn>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // ── Terminology glossary (E2 — canonical across the app) ──────────────────────
  //   Environmental aspect  = a register entry (ISO 14001; replaces "risk"/"environmental risk")
  //   Risks                 = tab name only (the register of aspects)
  //   Environmental Budget  = the CO₂ tab AND its page title (replaces "CO₂ Footprint Calculator")
  //   Action / Info         = the only status values, everywhere (replaces Open/In progress/Closed)
  //   Skip / Undo           = sentence case, like every other button
  // The steps (PROJECT_STEPS) run in the order a screening is run: Project info · Screening · Risks ·
  // Opportunities, then Environmental Budget · Waste Handling · BAT · Dashboard · Changes. Their tabs carry counts:
  // guide-word rows addressed, register entries.
  const progress = screeningProgress(project);
  const stepCount = id => id === "screening" ? progress.done + "/" + progress.total
                        : id === "risks" ? (aspects.length || null)
                        : id === "opportunities" ? (opps.length || null) : null;
  const stepTabStyle = active => ({ padding:"9px 8px 8px", fontSize:12, cursor:"pointer", fontFamily:T.sans,
    fontWeight:500, background:"transparent", border:"none", whiteSpace:"nowrap", display:"inline-flex", alignItems:"center", gap:5,
    borderBottom: active ? "2px solid "+T.teal : "2px solid transparent",
    marginBottom:"-1px", color: active ? T.teal : T.muted });
  const countStyle = active => ({ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, lineHeight:1.4, padding:"0 5px",
    borderRadius:9, background: active ? T.tealBg : T.surface2, color: active ? T.teal : T.muted,
    border:"1px solid "+(active ? T.tealBd : T.border) });

  return (
    <div style={{ flex:1, minHeight:0, display:"flex", flexDirection:"column", background:T.bg }}>
      {/* One shared toast, rendered once above every tab */}
      {toast && (
        <div role="status" aria-live="polite"
          style={{ position:"fixed", right:16, bottom:16, background:T.surface,
                   border:"1px solid "+T.tealBd, borderLeft:"3px solid "+T.teal,
                   borderRadius:7, padding:"9px 14px", fontSize:12, color:T.text,
                   boxShadow:"0 4px 16px rgba(0,0,0,0.18)", zIndex:80, maxWidth:340 }}>
          {toast}
        </div>
      )}
      {projectHeader}
      {/* ── Steps, in the order a screening is run; in a narrow window the second block wraps as a whole ── */}
      <div role="tablist" aria-label="Project sections"
        onKeyDown={e => {
          const i = Math.max(0, PROJECT_STEPS.findIndex(s => s.id === tab));
          let n = null;
          if (e.key==="ArrowRight") n = (i+1) % PROJECT_STEPS.length;
          else if (e.key==="ArrowLeft") n = (i-1+PROJECT_STEPS.length) % PROJECT_STEPS.length;
          else if (e.key==="Home") n = 0;
          else if (e.key==="End") n = PROJECT_STEPS.length-1;
          if (n!==null) {
            e.preventDefault(); setTab(PROJECT_STEPS[n].id);
            const el = document.getElementById("projtab-"+PROJECT_STEPS[n].id); if (el) el.focus();
          }
        }}
        style={{ display:"flex", flexWrap:"wrap", padding:"0 8px", background:T.surface, borderBottom:"1px solid "+T.border }}>
        {STEP_BLOCKS.map((block, bi) => (
          <div key={bi} style={{ display:"flex", flexWrap:"wrap" }}>
            {block.map(s => {
              const on = s.id === tab, n = stepCount(s.id);
              return (
                <button key={s.id} id={"projtab-"+s.id} role="tab" aria-selected={on}
                  tabIndex={on ? 0 : -1} onClick={()=>setTab(s.id)} style={stepTabStyle(on)}>
                  <span>{s.label}</span>
                  {n != null && <span style={countStyle(on)}>{n}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* ── The open step: the one scroll area, so bars and save rows inside it can stay in view ── */}
      <div data-scrollbox="" style={{ flex:1, minHeight:0, overflow:"auto" }}><div style={{ padding:"1.25rem" }}>
      {tab === "dashboard" && (
        <div>

          {/* ── KPI strip ── */}
          <div style={{ display:"grid", gridTemplateColumns:KPI_COLS, gap:8, marginBottom:"1.25rem" }}>
            <StatCard label="All aspects"   value={aspects.length + opps.length}                         filterId="all"  color={T.text}   border={T.border}   bg={T.surface}/>
            <StatCard label="Significant"   value={sigCount}                                              filterId="sig"  color={T.red}    border={T.redBd}    bg={T.redBg}/>
            <StatCard label="Action risks"  value={aspects.filter(a=>a.status==="Action").length}         filterId="action" color={T.amber}  border={T.amberBd}  bg={T.amberBg}/>
            <StatCard label="Opportunities ›" value={opps.length}                                         filterId="opps" color={T.purple} border={T.purpleBd} bg={T.purpleBg}/>
          </div>

          {/* ── Environmental Budget — itemised, additive, editable ── */}
          <EnvBudgetCard project={project} onChange={onChange} setTab={setTab} notify={notify}/>

          {/* ── GHG savings strip ── */}
          {opps.length > 0 && totalGhgSaving > 0 && (() => {
            const sc = calcPortfolioScopeSavings(opps);
            const fmtT = kg => kg>=1000?(kg/1000).toLocaleString("nb-NO",{maximumFractionDigits:1})+" t":Math.round(kg)+" kg";
            return (
              <div style={{ padding:"11px 16px", marginBottom:"1rem",
                             background:T.tealBg, border:"1px solid "+T.tealBd, borderRadius:7 }}>
                <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:6 }}>
                  <span style={{ fontSize:11, color:T.teal, fontWeight:500 }}>tCO₂e savings identified</span>
                  <span style={{ fontFamily:T.mono, fontSize:16, fontWeight:500, color:T.tealDark }}>{fmtGhg(totalGhgSaving)}</span>
                  <span style={{ fontSize:11, color:T.teal, marginLeft:"auto" }}>
                    {opps.filter(o=>calcGhgTotal(o)).length}/{opps.length} quantified
                  </span>
                </div>
                {(sc.s1+sc.s2+sc.s3)>0 && (
                  <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                    {[{l:"Scope 1",v:sc.s1,bg:T.redBg,c:T.red,bd:T.redBd},
                      {l:"Scope 2",v:sc.s2,bg:T.blueBg,c:T.blue,bd:T.blueBd},
                      {l:"Scope 3",v:sc.s3,bg:T.tealBg,c:T.teal,bd:T.tealBd}]
                      .filter(x=>x.v>0).map(({l,v,bg,c,bd})=>(
                      <span key={l} style={{ fontSize:11, padding:"2px 10px", borderRadius:4,
                                              background:bg, color:c, border:"1px solid "+bd }}>
                        {l}: <strong style={{ fontFamily:T.mono }}>{fmtT(v)}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {aspects.length === 0 && opps.length === 0 ? (
            <div style={{ textAlign:"center", padding:"2.5rem", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted }}>
              <p style={{ margin:"0 0 6px", fontSize:14, color:T.muted }}>No aspects or opportunities yet.</p>
              <p style={{ margin:"0 0 16px", fontSize:12 }}>Use the Screening tab to get started.</p>
              <Btn variant="primary" onClick={()=>setTab("screening")}>Open Screening</Btn>
            </div>
          ) : (
            <div style={{ display:"grid", gridTemplateColumns:formCols(2, 300, 20), gap:"20px", alignItems:"start" }}>

              {/* ── C: Risk Profile by Environmental Category ── */}
              <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:10, overflow:"hidden" }}>
                <div style={{ padding:"12px 16px", background:T.surface2, borderBottom:"1px solid "+T.border,
                  display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  <div>
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.1em", margin:"0 0 2px" }}>Risk Profile by Category</p>
                    <p style={{ fontSize:11, color:T.muted, margin:0 }}>
                      {aspects.length} aspect{aspects.length!==1?"s":""} across{" "}
                      {RISK_CATEGORIES.filter(rc=>aspects.some(a=>getCategoryLabel(a)===rc.cat)).length} categories
                    </p>
                  </div>
                  <div style={{ display:"flex", flexDirection:"column", gap:3, alignItems:"flex-end" }}>
                    {[{l:"Sig",bg:T.redBg,c:T.red,bd:T.redBd},{l:"Medium",bg:T.amberBg,c:T.amber,bd:T.amberBd},{l:"Low",bg:T.greenBg,c:T.green,bd:T.greenBd},
                      ...(aspects.some(a=>!calcSig(a)) ? [{l:"Not scored",bg:T.surface2,c:T.muted,bd:T.border}] : [])].map(({l,bg,c,bd})=>(
                      <span key={l} style={{ fontSize:TYPE.data, padding:"1px 7px", borderRadius:3,
                        background:bg, color:c, border:"1px solid "+bd, whiteSpace:"nowrap" }}>{l}</span>
                    ))}
                  </div>
                </div>
                <div style={{ padding:"14px 16px", display:"flex", flexDirection:"column", gap:7 }}>
                  {RISK_CATEGORIES.map(rc => {
                    const col       = COLOR_MAP[rc.color] || COLOR_MAP.gray;
                    const catAsps   = aspects.filter(a => getCategoryLabel(a) === rc.cat);
                    if (catAsps.length === 0) return null;
                    const sig   = catAsps.filter(a => calcSig(a)==="SIGNIFICANT").length;
                    const watch = catAsps.filter(a => calcSig(a)==="MEDIUM").length;
                    const low   = catAsps.filter(a => calcSig(a)==="Low").length;
                    const unsc  = catAsps.length - sig - watch - low;
                    const short = CAT_SHORT[rc.cat] || rc.cat.replace(/^\d+\. */,"");
                    return (
                      <div key={rc.cat} style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <div style={{ width:118, flexShrink:0 }}>
                          <span style={{ fontSize:10, fontWeight:600, padding:"3px 8px", borderRadius:4,
                            background:col.bg, color:col.head, border:"1px solid "+col.border,
                            display:"block", textAlign:"right", whiteSpace:"nowrap",
                            overflow:"hidden", textOverflow:"ellipsis" }}>
                            {short}
                          </span>
                        </div>
                        <div style={{ flex:1, height:24, display:"flex", borderRadius:5,
                          overflow:"hidden", gap:"1px", background:T.border, minWidth:0 }}>
                          {sig>0   && <div style={{ flex:sig,   background:T.red,   display:"flex", alignItems:"center", justifyContent:"center", minWidth:22 }}>
                            <span style={{ fontSize:10, fontWeight:700, color:"var(--bar-ink)" }}>{sig}</span></div>}
                          {watch>0 && <div style={{ flex:watch, background:T.amber, display:"flex", alignItems:"center", justifyContent:"center", minWidth:22 }}>
                            <span style={{ fontSize:10, fontWeight:700, color:"var(--bar-ink)" }}>{watch}</span></div>}
                          {low>0   && <div style={{ flex:low,   background:T.green, display:"flex", alignItems:"center", justifyContent:"center", minWidth:22 }}>
                            <span style={{ fontSize:10, fontWeight:700, color:"var(--bar-ink)" }}>{low}</span></div>}
                          {unsc>0  && <div style={{ flex:unsc,  background:T.muted, display:"flex", alignItems:"center", justifyContent:"center", minWidth:18 }}>
                            <span style={{ fontSize:TYPE.data, color:"var(--bar-ink)" }}>{unsc}</span></div>}
                        </div>
                        <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:600, color:T.muted,
                          width:28, textAlign:"right", flexShrink:0 }}>{catAsps.length}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── F: Top Risks + Top Opportunities (stacked) ── */}
              <div style={{ display:"flex", flexDirection:"column", gap:"1.25rem" }}>

                {/* Top 5 Risks */}
                <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:10, overflow:"hidden" }}>
                  <div style={{ padding:"12px 16px", background:T.surface2, borderBottom:"1px solid "+T.border,
                    display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                    <div>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, color:T.muted,
                        textTransform:"uppercase", letterSpacing:"0.1em", margin:"0 0 2px" }}>Top 5 Open Risks</p>
                      <p style={{ fontSize:11, color:T.muted, margin:0 }}>Highest-scoring open aspects</p>
                    </div>
                    <button onClick={()=>setTab("risks")}
                      style={{ fontSize:10, padding:"3px 10px", borderRadius:5,
                        border:"1px solid "+T.redBd, background:T.redBg, color:T.red,
                        cursor:"pointer", fontFamily:T.sans, fontWeight:500 }}>View all →</button>
                  </div>
                  {(() => {
                    const topRisks = aspects
                      .filter(a => a.status !== "Closed" && calcScore(a))
                      .sort((a,b) => (calcScore(b)||0) - (calcScore(a)||0))
                      .slice(0, 5);
                    if (topRisks.length === 0) return (
                      <div style={{ padding:"1.5rem", textAlign:"center", color:T.muted, fontSize:12 }}>No open scored aspects yet.</div>
                    );
                    return topRisks.map((a, i) => {
                      const score = calcScore(a); const sig = calcSig(a);
                      const sigC  = sig==="SIGNIFICANT" ? T.red : sig==="MEDIUM" ? T.amber : T.green;
                      return (
                        <div key={a.id} onClick={()=>setEditAspect(a)}
                          style={{ padding:"9px 14px 9px 12px",
                            borderBottom: i < topRisks.length-1 ? "1px solid "+T.rowBd : "none",
                            cursor:"pointer", display:"flex", alignItems:"center", gap:10,
                            borderLeft:"3px solid "+sigC, transition:"background 0.1s" }}
                          onMouseEnter={e=>e.currentTarget.style.background=T.surface2}
                          onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                          <span style={{ fontFamily:T.mono, fontSize:20, fontWeight:700,
                            color:sigC, width:34, textAlign:"center", flexShrink:0, lineHeight:1 }}>{score}</span>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ display:"flex", gap:5, alignItems:"center", marginBottom:2 }}>
                              <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.teal, fontWeight:600 }}>{a.ref}</span>
                              <span style={sigStyle(sig)}>{sig}</span>
                            </div>
                            <p style={{ fontSize:12, fontWeight:500, color:T.text, margin:0,
                              overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={a.aspect}>
                              {a.aspect||"—"}
                            </p>
                            {a.area && <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted, margin:"2px 0 0" }}>{a.area}</p>}
                          </div>
                          <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"2px 6px", borderRadius:3,
                            background:a.status==="Action"?T.redBg:T.slateBg,
                            color:a.status==="Action"?T.red:T.slate,
                            border:"1px solid "+(a.status==="Action"?T.redBd:T.slateBd), flexShrink:0 }}>{a.status}</span>
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Top 3 Opportunities */}
                <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:10, overflow:"hidden" }}>
                  <div style={{ padding:"12px 16px", background:T.surface2, borderBottom:"1px solid "+T.border,
                    display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                    <div>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, color:T.muted,
                        textTransform:"uppercase", letterSpacing:"0.1em", margin:"0 0 2px" }}>Top 3 Opportunities</p>
                      <p style={{ fontSize:11, color:T.muted, margin:0 }}>Highest-priority open opportunities</p>
                    </div>
                    <button onClick={()=>setTab("opportunities")}
                      style={{ fontSize:10, padding:"3px 10px", borderRadius:5,
                        border:"1px solid "+T.purpleBd, background:T.purpleBg, color:T.purple,
                        cursor:"pointer", fontFamily:T.sans, fontWeight:500 }}>View all →</button>
                  </div>
                  {(() => {
                    const topOpps = opps
                      .filter(o => calcOppScore(o) > 0)
                      .sort((a,b) => calcOppScore(b) - calcOppScore(a))
                      .slice(0, 3);
                    if (topOpps.length === 0) return (
                      <div style={{ padding:"1.5rem", textAlign:"center", color:T.muted, fontSize:12 }}>No open opportunities scored yet.</div>
                    );
                    return topOpps.map((o, i) => {
                      const score  = calcOppScore(o);
                      const pq     = oppQuadrant(o);
                      const pLabel = pq.label;
                      const pC     = { bg:pq.bg, c:pq.c, bd:pq.bd };
                      const ghg    = calcGhgTotal(o);
                      return (
                        <div key={o.id} onClick={()=>setEditOpp(o)}
                          style={{ padding:"9px 14px 9px 12px",
                            borderBottom: i < topOpps.length-1 ? "1px solid "+T.rowBd : "none",
                            cursor:"pointer", display:"flex", alignItems:"center", gap:10,
                            borderLeft:"3px solid "+pC.c, transition:"background 0.1s" }}
                          onMouseEnter={e=>e.currentTarget.style.background=T.surface2}
                          onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                          <div style={{ flexShrink:0, width:34, textAlign:"center" }}>
                            <div style={{ fontFamily:T.mono, fontSize:18, fontWeight:700, color:pC.c, lineHeight:1 }}>{score}</div>
                            <span style={{ fontFamily:T.mono, fontSize:TYPE.data, padding:"1px 5px", borderRadius:3,
                              background:pC.bg, color:pC.c, border:"1px solid "+pC.bd, display:"inline-block", marginTop:2 }}>{pLabel}</span>
                          </div>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ display:"flex", gap:5, alignItems:"center", marginBottom:2 }}>
                              <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.purple, fontWeight:600 }}>{o.ref}</span>
                              {o.type && <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted,
                                overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:140 }}>{o.type}</span>}
                            </div>
                            <p style={{ fontSize:12, fontWeight:500, color:T.text, margin:0,
                              overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={o.description}>
                              {o.description||"—"}
                            </p>
                            {ghg && <span style={{ fontFamily:T.mono, fontSize:10, color:T.teal, fontWeight:600, marginTop:2, display:"inline-block" }}>
                              {ghg>=1000?(ghg/1000).toFixed(1)+"t":Math.round(ghg)+"kg"} CO₂e identified
                            </span>}
                          </div>

                        </div>
                      );
                    });
                  })()}
                </div>

              </div>{/* end right column */}
            </div>
          )}

        </div>
      )}

      {tab === "screening" && (
        <ScreeningTab project={project} onChange={onChange} onAddAspect={saveAspect} onAddOpp={saveOpp} notify={notify}
          back={screeningBack} onBackDone={() => setScreeningBack(null)}
          onJump={(kind, id, back) => {
            // A registered guide word opens its register entry while the Screening tab stays selected,
            // so Back, Cancel or Save return to Screening, which comes back as it was left
            if (kind === "risks") { const a = aspects.find(x=>x.id===id); if (a) { setScreeningBack(back||null); setEditAspect(a); } }
            else { const o = opps.find(x=>x.id===id); if (o) { setScreeningBack(back||null); setEditOpp(o); } }
          }}/>
      )}

      {tab === "risks" && (
        <div>
          <div style={{ display:"flex", gap:8, marginBottom:"1rem", alignItems:"center", flexWrap:"wrap" }}>
            {/* Aspects are added from the Screening tab's guide words; this register filters and edits them */}
            <div style={{ display:"flex", gap:3, marginLeft:"auto", flexWrap:"wrap" }}>
              {["All","SIGNIFICANT","MEDIUM","Low","Not scored"].map(f => (
                <button key={f} onClick={()=>setAspFilter(f)}
                  style={{ fontFamily:T.mono, padding:"4px 9px", fontSize:10, borderRadius:4, cursor:"pointer",
                           fontWeight:aspFilter===f?500:400, letterSpacing:"0.03em",
                           border: aspFilter===f ? "1px solid "+T.teal : "1px solid "+T.border,
                           background: aspFilter===f ? T.tealBg : "transparent",
                           color: aspFilter===f ? T.teal : T.muted }}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          {filteredAspects.length === 0 ? (
            <div style={{ textAlign:"center", padding:"3rem", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted, fontSize:12 }}>
              {aspects.length===0
                ? <><p style={{ margin:"0 0 12px" }}>No aspects yet</p><Btn variant="primary" onClick={()=>setTab("screening")}>Open Screening</Btn></>
                : "No aspects match filter: "+aspFilter+"."}
            </div>
          ) : (
            <div>
              {selectedAsp.size > 0 && (
                <BulkBar count={selectedAsp.size}
                  accentColor={T.teal} accentBg={T.tealBg} accentBd={T.tealBd}
                  statusOptions={STATUSES}
                  onDelete={bulkDeleteAspects}
                  onStatusChange={s => s ? bulkSetAspStatus(s) : setSelectedAsp(new Set())}/>
              )}
              <AspectTable rows={filteredAspects} onEdit={setEditAspect} onDelete={deleteAspect} selection={selectedAsp} onToggle={toggleSelAsp} onToggleAll={toggleAllAsp}/>
            </div>
          )}
        {/* ── Risk Matrix ── */}
        <div style={{ marginTop:"2.5rem" }}>
          <div style={{ marginBottom:"0.75rem" }}>
            <h3 style={{ margin:"0 0 2px", fontSize:14, fontWeight:700, color:T.text }}>Environmental Risk Matrix</h3>
            <p style={{ margin:0, fontSize:12, color:T.muted }}>Consequence × Probability — click any ring to open and edit</p>
          </div>

          {aspects.length === 0 ? (
            <div style={{ padding:"2rem", textAlign:"center", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted, fontSize:12 }}>
              No aspects registered yet.
            </div>
          ) : (() => {
            // Room for two 36 px rings side by side; a cell with more grows taller and its row with it. The matrix is
            // 500 px wide (18 + 72 + 5 × 82), inside the 503 px the page gives it in a 587 px pane with the sidebar
            // collapsed to its rail
            const CELL = 82, LBL_W = 72;

            const cellStyle = (sv, pb) => {
              const z = matrixZone(sv, pb);
              if (z === "SIGNIFICANT") return { bg:T.redBg,   bd:T.redBd,   tc:T.red };
              if (z === "Low")         return { bg:T.greenBg, bd:T.greenBd, tc:T.green };
              return                           { bg:T.amberBg, bd:T.amberBd, tc:T.amber };
            };

            const rGrid = {};
            aspects.forEach(a => {
              if (!isAspectScored(a)) return;
              const sv = Math.min(5,Math.max(1,parseInt(a.severity)));
              const pb = Math.min(5,Math.max(1,parseInt(a.probability)));
              const k  = sv+","+pb;
              if (!rGrid[k]) rGrid[k] = [];
              rGrid[k].push(a);
            });
            const unplotted = aspects.filter(a => !isAspectScored(a));

            const CON_ROWS = [
              {v:5,lbl:"Catastrophic"},
              {v:4,lbl:"Major"},
              {v:3,lbl:"Moderate"},
              {v:2,lbl:"Minor"},
              {v:1,lbl:"Negligible"},
            ];
            const PROB_COLS = [
              {v:1,lbl:"Very unlikely",pct:"0–1%"},
              {v:2,lbl:"Unlikely",     pct:"1–5%"},
              {v:3,lbl:"Possible",     pct:"5–25%"},
              {v:4,lbl:"Likely",       pct:"25–50%"},
              {v:5,lbl:"Very likely",  pct:"50–100%"},
            ];

            return (
              <div>
                <div style={{ overflowX:"auto", marginBottom:"1.25rem" }}>
                  <div style={{ display:"flex", flexDirection:"column", width:"fit-content" }}>
                    {/* X-axis header */}
                    <div style={{ display:"flex", height:62, alignItems:"flex-end", paddingBottom:5, marginLeft:18+LBL_W }}>
                      {PROB_COLS.map(({v,lbl,pct}) => (
                        <div key={v} style={{ width:CELL, textAlign:"center", flexShrink:0, paddingBottom:2 }}>
                          <div style={{ fontSize:12, fontWeight:700, color:T.muted,  lineHeight:1.3 }}>{v}</div>
                          <div style={{ fontSize:TYPE.data,  fontWeight:400, color:T.muted,  lineHeight:1.3 }}>{lbl}</div>
                          <div style={{ fontSize:TYPE.data,  fontWeight:400, color:T.muted,  lineHeight:1.3 }}>{pct}</div>
                        </div>
                      ))}
                    </div>

                    <div style={{ display:"flex" }}>
                      {/* Y-axis */}
                      <div style={{ width:18, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                        <span style={{ fontSize:TYPE.data, fontWeight:700, color:T.muted, transform:"rotate(-90deg)",
                          whiteSpace:"nowrap", textTransform:"uppercase", letterSpacing:"0.07em" }}>
                          CONSEQUENCE →
                        </span>
                      </div>
                      <div>
                        {/* each row carries its own label, so the label follows when the row grows */}
                        {CON_ROWS.map(({v:sv,lbl}) => (
                          <div key={sv} style={{ display:"flex" }}>
                            <div style={{ width:LBL_W, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"flex-end",
                              paddingRight:8, boxSizing:"border-box" }}>
                              <div style={{ textAlign:"right" }}>
                                <div style={{ fontSize:12, fontWeight:700, color:T.muted, lineHeight:1.25 }}>{sv}</div>
                                <div style={{ fontSize:TYPE.data, color:T.muted, lineHeight:1.25 }}>{lbl}</div>
                              </div>
                            </div>
                            {PROB_COLS.map(({v:pb}) => {
                              const c     = cellStyle(sv, pb);
                              const items = rGrid[sv+","+pb]||[];
                              return (
                                <div key={pb} style={{ width:CELL, minHeight:CELL, flexShrink:0,
                                  background:c.bg, border:"1px solid "+c.bd, position:"relative", boxSizing:"border-box",
                                  display:"flex", flexWrap:"wrap", alignContent:"center", alignItems:"center", justifyContent:"center",
                                  gap:4, padding:"18px 2px 4px" }}>
                                  <span style={{ position:"absolute", top:3, left:5, fontSize:TYPE.data, fontWeight:700,
                                    color:c.tc, opacity:0.4, lineHeight:1, userSelect:"none" }}>
                                    {sv*pb}
                                  </span>
                                  {items.map((a, i) => {
                                    // a scored aspect always has a significance; Low is the old dots' fallback
                                    const sig = calcSig(a) || "Low", info = a.status === "Info", req = riskReqWords(a);
                                    return (
                                      <button key={a.id||i} type="button" onClick={()=>setEditAspect(a)}
                                        title={(a.ref||"")+" — "+(a.aspect||"")+"\nC"+sv+" × P"+pb+" = "+sv*pb+" · "+SIG_WORDS[sig]
                                          +(req ? " · "+req[0].toUpperCase()+req.slice(1) : "")+(a.status ? " · "+a.status : "")}
                                        aria-label={(a.ref||"aspect")+" — "+(a.aspect||"")+", C"+sv+" × P"+pb+" = "+(sv*pb)+", "
                                          +SIG_WORDS[sig].toLowerCase()+(info ? ", information only" : "")+(req ? ", "+req : "")}
                                        style={{ display:"block", padding:0, margin:0, background:"none", border:"none", borderRadius:"50%", cursor:"pointer" }}>
                                        <RiskRing sig={sig} info={info} req={!!req} label={shortRef(a.ref)}/>
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ width:CELL*5, marginLeft:18+LBL_W, textAlign:"center", paddingTop:7 }}>
                      <span style={{ fontSize:TYPE.data, fontWeight:700, color:T.muted, textTransform:"uppercase", letterSpacing:"0.07em" }}>
                        PROBABILITY OF OCCURRENCE →
                      </span>
                    </div>
                  </div>
                </div>

                {/* Legend row — three in a row when they fit, then the key and consequences with probabilities
                    below, then one above the other */}
                <div style={{ display:"flex", flexWrap:"wrap", gap:12 }}>

                  {/* Zone key + rings */}
                  <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"1 1 175px" }}>
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 8px" }}>Zone key</p>
                    {[
                      {bg:T.redBg,  bd:T.redBd,  c:T.red,  z:"SIGNIFICANT",d:"Immediate action & senior sign-off"},
                      {bg:T.amberBg,bd:T.amberBd,c:T.amber,z:"MEDIUM",       d:"Active management & monitoring"},
                      {bg:T.greenBg,bd:T.greenBd,c:T.green,z:"Low",         d:"Standard controls sufficient"},
                    ].map(({bg,bd,c,z,d})=>(
                      <div key={z} style={{ display:"flex", gap:7, alignItems:"flex-start", marginBottom:7 }}>
                        <div style={{ width:14, height:14, borderRadius:3, background:bg,
                          border:"2px solid "+bd, flexShrink:0, marginTop:1 }}/>
                        <div>
                          <div style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, color:c }}>{z}</div>
                          <div style={{ fontSize:TYPE.data, color:T.muted, lineHeight:1.4 }}>{d}</div>
                        </div>
                      </div>
                    ))}
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", margin:"10px 0 7px" }}>Ring = Significance</p>
                    {/* the three colours, then the dash and the corner dot below a rule */}
                    {RISK_RING_KEY.map(({l,sig,info,req,apart})=>(
                      <div key={l} style={{ display:"flex", alignItems:"center", gap:7, marginBottom:5,
                        ...(apart ? { borderTop:"1px solid "+T.border, paddingTop:6, marginTop:6 } : {}) }}>
                        <RiskRing sig={sig} info={info} req={req} size={20}/>
                        <span style={{ fontSize:TYPE.data, color:T.muted }}>{l}</span>
                      </div>
                    ))}
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", margin:"10px 0 0" }}>Centre = Ref (014 = ASP-014)</p>
                  </div>

                  {/* Consequence */}
                  <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"2 1 220px" }}>
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 10px" }}>Consequence levels</p>
                    {[
                      {code:"5",label:"Catastrophic",desc:"Irreversible damage or ecosystem collapse; prosecution and/or licence revocation risk."},
                      {code:"4",label:"Major",       desc:"Significant lasting damage; likely regulatory breach; remediation required over years."},
                      {code:"3",label:"Moderate",    desc:"Noticeable environmental harm; active management required; recovery within 1–2 years."},
                      {code:"2",label:"Minor",       desc:"Limited, localised impact; natural recovery within months; no regulatory breach."},
                      {code:"1",label:"Negligible",  desc:"No lasting effect; fully recoverable within days or weeks."},
                    ].map(({code,label,desc})=>(
                      <div key={code} style={{ marginBottom:9 }}>
                        <div style={{ display:"flex", gap:6, alignItems:"baseline", marginBottom:2 }}>
                          <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.text }}>{code}</span>
                          <span style={{ fontSize:10, fontWeight:600, color:T.muted }}>{label}</span>
                        </div>
                        <p style={{ fontSize:10, color:T.muted, margin:0, lineHeight:1.55 }}>{desc}</p>
                      </div>
                    ))}
                  </div>

                  {/* Probability */}
                  <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"2 1 220px" }}>
                    <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 10px" }}>Probability levels</p>
                    {[
                      {code:"5",label:"Very likely",   range:"50–100%",desc:"Will almost certainly occur without controls in place."},
                      {code:"4",label:"Likely",         range:"25–50%", desc:"Expected to occur at some point during this project without controls."},
                      {code:"3",label:"Possible",       range:"5–25%",  desc:"Has occurred under comparable conditions in similar projects."},
                      {code:"2",label:"Unlikely",       range:"1–5%",   desc:"Could occur but is rare; no credible mechanism on this project."},
                      {code:"1",label:"Very unlikely",  range:"0–1%",   desc:"Theoretically possible; no realistic pathway without a major unforeseen upset."},
                    ].map(({code,label,range,desc})=>(
                      <div key={code} style={{ marginBottom:9 }}>
                        <div style={{ display:"flex", gap:6, alignItems:"baseline", marginBottom:2 }}>
                          <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.text }}>{code}</span>
                          <span style={{ fontSize:10, fontWeight:600, color:T.muted }}>{label}</span>
                          <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted }}>{range}</span>
                        </div>
                        <p style={{ fontSize:10, color:T.muted, margin:0, lineHeight:1.55 }}>{desc}</p>
                      </div>
                    ))}
                  </div>

                </div>

                {unplotted.length > 0 && (
                  <p style={{ fontSize:11, color:T.muted, margin:"0.75rem 0 0" }}>
                    {unplotted.length} aspect{unplotted.length!==1?"s":""} not plotted — consequence or probability not yet set.
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    )}

      {tab === "opportunities" && (
        <div>
          <div style={{ display:"flex", gap:8, marginBottom:"1rem", alignItems:"center", flexWrap:"wrap" }}>
            {/* Opportunities are added from the Screening tab's categories; this register edits them */}
            <span style={{ marginLeft:"auto", fontSize:12, color:T.muted }}>
              {opps.length} opportunit{opps.length!==1?"ies":"y"}
            </span>
          </div>

          {filteredOpps.length === 0 ? (
            <div style={{ textAlign:"center", padding:"3rem", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted, fontSize:12 }}>
              <p style={{ margin:"0 0 12px" }}>No opportunities yet</p>
              <Btn variant="primary" onClick={()=>setTab("screening")}>Open Screening</Btn>
            </div>
          ) : (
            <div>
              {selectedOpp.size > 0 && (
                <BulkBar count={selectedOpp.size}
                  accentColor={T.purple} accentBg={T.purpleBg} accentBd={T.purpleBd}
                  statusOptions={[]}
                  onDelete={bulkDeleteOpps}
                  onStatusChange={s => setSelectedOpp(new Set())}/>
              )}
              <OppTable rows={filteredOpps} onEdit={setEditOpp} onDelete={deleteOpp} selection={selectedOpp} onToggle={toggleSelOpp} onToggleAll={toggleAllOpp}/>
            </div>
          )}

          {/* ── Opportunity Priority Matrix ── */}
          <div style={{ marginTop:"2.5rem" }}>
            <div style={{ marginBottom:"0.75rem" }}>
              <h3 style={{ margin:"0 0 2px", fontSize:14, fontWeight:700, color:T.text }}>Opportunity Priority Matrix</h3>
              <p style={{ margin:0, fontSize:12, color:T.muted }}>Environmental Value × Feasibility — click any ring to open and edit</p>
            </div>

            {opps.length === 0 ? (
              <div style={{ padding:"2rem", textAlign:"center", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted, fontSize:12 }}>
                No opportunities registered yet.
              </div>
            ) : (() => {
              // Room for four 36 px rings, two by two; a cell with more grows taller and its row with it.
              // The matrix is 490 px wide, inside the 503 px the page gives it in a 587 px pane with the sidebar
              // collapsed to its rail
              const CELL = 88;
              // One source: cell coords map to a synthetic opp so the matrix uses the same quadrant helper
              const oppQ = (ev, feas) => oppQuadrant({ envValue: ev, feasibility: feas });
              const isQCorner = (ev, feas) =>
                (ev===1&&feas===5)||(ev===5&&feas===5)||(ev===1&&feas===1)||(ev===5&&feas===1);
              const oGrid = {};
              // Not scored yet (no environmental value or feasibility) = not plotted; counted under the matrix
              const unplottedOpps = opps.filter(o => !isOppScored(o));
              opps.forEach(o => {
                if (!isOppScored(o)) return;
                const ev   = Math.min(5,Math.max(1,parseInt(o.envValue)||1));
                const feas = Math.min(5,Math.max(1,parseInt(o.feasibility)||1));
                const k = ev+","+feas;
                if (!oGrid[k]) oGrid[k] = [];
                oGrid[k].push(o);
              });
              const FEAS_ROWS = [
                {v:5,code:"5",lbl:"Easy"},{v:4,code:"4",lbl:"Achievable"},{v:3,code:"3",lbl:"Moderate"},
                {v:2,code:"2",lbl:"Difficult"},{v:1,code:"1",lbl:"Very difficult"},
              ];
              const ENV_COLS = [
                {v:1,code:"1",lbl:"Negligible"},{v:2,code:"2",lbl:"Minor"},{v:3,code:"3",lbl:"Moderate"},
                {v:4,code:"4",lbl:"Significant"},{v:5,code:"5",lbl:"Major"},
              ];
              return (
                <div>
                  <div style={{ overflowX:"auto" }}>
                    <div style={{ display:"flex", flexDirection:"column", width:"fit-content" }}>
                      <div style={{ display:"flex", flexDirection:"column", marginLeft:50 }}>
                        <div style={{ width:CELL*5, textAlign:"center", paddingBottom:4 }}>
                          <span style={{ fontSize:TYPE.data, fontWeight:700, color:T.muted, textTransform:"uppercase", letterSpacing:"0.07em" }}>
                            ENVIRONMENTAL VALUE →
                          </span>
                        </div>
                        <div style={{ display:"flex", marginBottom:2 }}>
                          {ENV_COLS.map(c => (
                            <div key={c.v} style={{ width:CELL, flexShrink:0, textAlign:"center" }}>
                              <span style={{ fontSize:12, fontWeight:700, color:T.muted }}>{c.code}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div style={{ display:"flex" }}>
                        <div style={{ width:20, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                          <span style={{ fontSize:TYPE.data, fontWeight:700, color:T.muted, transform:"rotate(-90deg)",
                            whiteSpace:"nowrap", textTransform:"uppercase", letterSpacing:"0.07em" }}>FEASIBILITY →</span>
                        </div>
                        <div>
                          {/* each row carries its own label, so the label follows when the row grows */}
                          {FEAS_ROWS.map(({v:feas, code}) => (
                            <div key={feas} style={{ display:"flex" }}>
                              <div style={{ width:30, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"flex-end", paddingRight:6, boxSizing:"border-box" }}>
                                <span style={{ fontSize:12, fontWeight:700, color:T.muted }}>{code}</span>
                              </div>
                              {ENV_COLS.map(({v:ev}) => {
                                const q = oppQ(ev, feas);
                                const items = oGrid[ev+","+feas]||[];
                                const isC = isQCorner(ev, feas);
                                return (
                                  <div key={ev} style={{ width:CELL, minHeight:CELL, flexShrink:0,
                                    background:q.bg, border:"1px solid "+q.bd,
                                    display:"flex", flexWrap:"wrap", alignContent:"center", alignItems:"center", justifyContent:"center",
                                    gap:4, padding:4, boxSizing:"border-box" }}>
                                    {items.length===0 && isC && (
                                      <span style={{ fontSize:TYPE.data, fontWeight:700, color:q.c, opacity:0.5, textAlign:"center", lineHeight:1.3, pointerEvents:"none" }}>{q.label}</span>
                                    )}
                                    {items.map((o, i) => {
                                      const bv = bizValueOf(o), score = calcOppScore(o);
                                      return (
                                        <button key={o.id||i} type="button" onClick={()=>setEditOpp(o)}
                                          title={(o.ref||"")+" — "+(o.description||"").slice(0,55)+"\nEnv: "+ev+" · Feas: "+feas+" · Business: "+bizValueWords(bv)+" · Score: "+(score||"not scored")}
                                          aria-label={(o.ref||"opportunity")+" — "+(o.type||(o.description||"").slice(0,40))+", "+q.label+", business value "+bizValueWords(bv)+(score ? ", score "+score : "")}
                                          style={{ display:"block", padding:0, margin:0, background:"none", border:"none", borderRadius:"50%", cursor:"pointer" }}>
                                          <BizRing bv={bv} label={shortRef(o.ref)}/>
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Legend panels — three in a row when they fit, then the guide and value scale with feasibility
                      below, then one above the other */}
                  <div style={{ display:"flex", flexWrap:"wrap", gap:12, marginTop:"1.25rem" }}>
                    <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"1 1 180px" }}>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 8px" }}>Quadrant guide</p>
                      {[
                        {l:"Pursue",      c:T.purple,bd:T.purpleBd,bg:T.purpleBg,d:"Low environmental effort, high feasibility"},
                        {l:"Quick win",   c:T.green, bd:T.greenBd, bg:T.greenBg, d:"High value and achievable"},
                        {l:"Plan",        c:T.blue,  bd:T.blueBd,  bg:T.blueBg,  d:"High value but low feasibility"},
                        {l:"Deprioritize",c:T.slate, bd:T.slateBd, bg:T.slateBg, d:"Low value and low feasibility"},
                      ].map(({l,c,bd,bg,d})=>(
                        <div key={l} style={{ display:"flex", gap:7, alignItems:"flex-start", marginBottom:8 }}>
                          <div style={{ width:14, height:14, borderRadius:3, background:bg, border:"2px solid "+bd, flexShrink:0, marginTop:1 }}/>
                          <div>
                            <div style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, color:c }}>{l}</div>
                            <div style={{ fontSize:TYPE.data, color:T.muted, lineHeight:1.4 }}>{d}</div>
                          </div>
                        </div>
                      ))}
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.08em", margin:"10px 0 7px" }}>Ring = Business value</p>
                      {/* the traffic light, then None or negative below a rule, apart from it */}
                      {[...BIZ_VALUE_KEY, { v:0, l:"Not scored", apart:false }].map(({v,l,apart})=>(
                        <div key={l} style={{ display:"flex", alignItems:"center", gap:7, marginBottom:5,
                          ...(apart ? { borderTop:"1px solid "+T.border, paddingTop:6, marginTop:6 } : {}) }}>
                          <BizRing bv={v} size={20}/>
                          <span style={{ fontSize:TYPE.data, color:T.muted }}>{l}</span>
                        </div>
                      ))}
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.08em", margin:"10px 0 0" }}>Centre = Ref (009 = OPP-009)</p>
                    </div>

                    <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"2 1 220px" }}>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 10px" }}>Environmental Value (x-axis)</p>
                      {[
                        {v:5,l:"Major",      d:"Transformational environmental benefit; measurable at portfolio or regional scale."},
                        {v:4,l:"Significant",d:"Clear, quantifiable benefit; materially reduces impact or footprint."},
                        {v:3,l:"Moderate",   d:"Meaningful improvement; reduces environmental impact in a targeted area."},
                        {v:2,l:"Minor",      d:"Small marginal improvement; limited contribution overall."},
                        {v:1,l:"Negligible", d:"Negligible direct benefit; primarily internal or administrative gain."},
                      ].map(({v,l,d})=>(
                        <div key={v} style={{ marginBottom:9 }}>
                          <div style={{ display:"flex", gap:6, alignItems:"baseline", marginBottom:2 }}>
                            <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.text }}>{v}</span>
                            <span style={{ fontSize:10, fontWeight:600, color:T.muted }}>{l}</span>
                          </div>
                          <p style={{ fontSize:10, color:T.muted, margin:0, lineHeight:1.55 }}>{d}</p>
                        </div>
                      ))}
                    </div>

                    <div style={{ background:T.surface, border:"1px solid "+T.border, borderRadius:8, padding:"12px 14px", flex:"2 1 220px" }}>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted, textTransform:"uppercase", letterSpacing:"0.08em", margin:"0 0 10px" }}>Implementation Feasibility (y-axis)</p>
                      {[
                        {v:5,l:"Easy",         d:"Implementable with existing resources; no regulatory hurdles; quick payback."},
                        {v:4,l:"Achievable",   d:"Feasible within normal constraints; modest investment or process change."},
                        {v:3,l:"Moderate",     d:"Requires dedicated effort, some investment, or cross-team coordination."},
                        {v:2,l:"Difficult",    d:"Significant barriers: cost, technology maturity, or regulatory complexity."},
                        {v:1,l:"Very difficult",d:"Not feasible without major breakthroughs in technology, funding, or regulation."},
                      ].map(({v,l,d})=>(
                        <div key={v} style={{ marginBottom:9 }}>
                          <div style={{ display:"flex", gap:6, alignItems:"baseline", marginBottom:2 }}>
                            <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.text }}>{v}</span>
                            <span style={{ fontSize:10, fontWeight:600, color:T.muted }}>{l}</span>
                          </div>
                          <p style={{ fontSize:10, color:T.muted, margin:0, lineHeight:1.55 }}>{d}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  {unplottedOpps.length > 0 && (
                    <p style={{ fontSize:11, color:T.muted, margin:"0.75rem 0 0" }}>
                      {unplottedOpps.length} opportunit{unplottedOpps.length!==1?"ies":"y"} not plotted — environmental value or feasibility not yet set.
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      <div style={{ display: tab === "footprint" ? undefined : "none" }}>
        <FootprintTab project={project} onChange={onChange} onOpenDashboard={() => setTab("dashboard")} active={tab === "footprint"}/>
      </div>


      {tab === "waste" && <WasteTab project={project} onChange={onChange} notify={notify}/>}

      {tab === "bat" && <BatTab project={project} onChange={onChange} notify={notify}/>}

      {tab === "changes" && (()=>{
        const now = new Date();
        const weekStart = new Date(now); weekStart.setDate(now.getDate()-now.getDay()); weekStart.setHours(0,0,0,0);
        const weekEnd   = new Date(weekStart); weekEnd.setDate(weekStart.getDate()+6);
        const fromMs = new Date(clFrom).getTime();
        const toMs   = new Date(clTo+"T23:59:59").getTime();
        const filtered = [...changelog].reverse().filter(e=>{
          const t = new Date(e.ts).getTime();
          return t>=fromMs && t<=toMs;
        });
        return(
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:"1rem", flexWrap:"wrap" }}>
            <div>
              <h3 style={{ margin:"0 0 2px", fontSize:14, fontWeight:600, fontFamily:T.sans }}>Change log</h3>
              <p style={{ margin:0, fontSize:12, color:T.muted }}>{filtered.length} change{filtered.length!==1?"s":""} in range · {changelog.length} total</p>
            </div>
            <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
              <span style={{ fontSize:11, color:T.muted }}>From</span>
              <input type="date" value={clFrom} onChange={e=>setClFrom(e.target.value)}
                style={{ padding:"4px 8px", fontSize:12, borderRadius:5, border:"1px solid "+T.border, background:T.surface, color:T.text, fontFamily:T.sans }}/>
              <span style={{ fontSize:11, color:T.muted }}>to</span>
              <input type="date" value={clTo} onChange={e=>setClTo(e.target.value)}
                style={{ padding:"4px 8px", fontSize:12, borderRadius:5, border:"1px solid "+T.border, background:T.surface, color:T.text, fontFamily:T.sans }}/>
              <button onClick={()=>{setClFrom(weekStart.toISOString().slice(0,10));const wd=new Date(now);wd.setDate(now.getDate()+(6-now.getDay()));setClTo(wd.toISOString().slice(0,10));}}
                style={{ fontSize:11, padding:"4px 10px", borderRadius:5, border:"1px solid "+T.tealBd, background:T.tealBg, color:T.teal, cursor:"pointer", fontFamily:T.sans }}>
                This week
              </button>
              <button onClick={()=>{const m=new Date(now); m.setDate(1); setClFrom(m.toISOString().slice(0,10)); const me=new Date(now.getFullYear(),now.getMonth()+1,0); setClTo(me.toISOString().slice(0,10));}}
                style={{ fontSize:11, padding:"4px 10px", borderRadius:5, border:"1px solid "+T.border, background:"transparent", color:T.muted, cursor:"pointer", fontFamily:T.sans }}>
                This month
              </button>
              <button onClick={()=>{const y=now.getFullYear(); setClFrom(y+"-01-01"); setClTo(y+"-12-31");}}
                style={{ fontSize:11, padding:"4px 10px", borderRadius:5, border:"1px solid "+T.border, background:"transparent", color:T.muted, cursor:"pointer", fontFamily:T.sans }}>
                This year
              </button>
            </div>
          </div>
          {filtered.length === 0 ? (
            <div style={{ textAlign:"center", padding:"3rem", background:T.surface, borderRadius:8, border:"1px solid "+T.border, color:T.muted, fontSize:12 }}>
              No changes in this date range.{changelog.length>0?" Adjust the date range to see older entries.":""}
            </div>
          ) : (
            <div style={{ background:T.surface, borderRadius:8, border:"1px solid "+T.border, overflow:"hidden" }}>
              {filtered.map((entry, i) => {
                const isAdd    = entry.action.startsWith("Added");
                const isEdit   = entry.action.startsWith("Edited");
                const isDel    = entry.action.startsWith("Deleted");
                const dot      = isAdd ? T.teal : isEdit ? T.amber : T.red;
                const ts       = new Date(entry.ts);
                const dateStr  = ts.toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" });
                const timeStr  = ts.toLocaleTimeString("en-GB", { hour:"2-digit", minute:"2-digit" });
                return (
                  <div key={entry.id} style={{ display:"flex", gap:12, padding:"10px 16px",
                                               borderBottom: i < filtered.length-1 ? "1px solid "+T.rowBd : "none",
                                               alignItems:"flex-start" }}>
                    <div style={{ width:8, height:8, borderRadius:"50%", background:dot, marginTop:6, flexShrink:0 }}/>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"baseline", gap:8, marginBottom:4, flexWrap:"wrap" }}>
                        <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:500,
                                       color: isAdd?T.teal:isDel?T.red:T.amber,
                                       background: isAdd?T.tealBg:isDel?T.redBg:T.amberBg,
                                       padding:"1px 6px", borderRadius:3, flexShrink:0 }}>
                          {entry.action}
                        </span>
                        <span style={{ fontSize:12, color:T.text, fontWeight:500 }}>
                          {entry.detail}
                        </span>
                      </div>
                      {(entry.fields||[]).length>0&&(
                        <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
                          {(entry.fields||[]).filter(f=>f.v||f.to).map((f,fi)=>(
                            <span key={fi} style={{ fontSize:11, padding:"2px 8px", borderRadius:10,
                                                    background:T.surface2, border:"1px solid "+T.border,
                                                    color:T.muted, display:"flex", alignItems:"center", gap:4 }}>
                              <span style={{ color:T.faint, fontSize:10 }}>{f.k}</span>
                              {f.from!==undefined
                                ? <><span style={{ color:T.muted, textDecoration:"line-through", fontSize:10 }}>{f.from}</span>
                                    <span style={{ color:T.faint, fontSize:TYPE.data }}>→</span>
                                    <span style={{ color:T.text }}>{f.to}</span></>
                                : <span style={{ color:T.text }}>{f.v}</span>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ flexShrink:0, textAlign:"right" }}>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted, margin:0 }}>{dateStr}</p>
                      <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted, margin:"1px 0 0" }}>{timeStr}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        );
      })()}

      {/* ── Project info: the project's set-up, the first step of a screening. Its details with the project
          file actions at their foot, then the workshop sessions and who attended, then on to Screening ── */}
      {tab === "info" && (() => {
        // Collect existing contract names for datalist
        const existingContracts = [...new Set((allProjects||[]).map(p=>p.contract||"").filter(Boolean))];
        // Check if projectId is unique
        const idTaken = (allProjects||[]).some(p=>p.id!==project.id && p.projectId && p.projectId===(project.projectId||""));
        // Importing a file replaces the whole project, so a project with any work in it asks first
        const hasContent = projectHasWork(project);
        const pickImport = file => { if (!file) return; if (hasContent) setPendingImport(file); else importProjectFile(file); };

        const sessions    = project.attendeeSessions || [];
        const setSessions = (next) => onChange({ ...project, attendeeSessions: next });
        const addSession = () => {
          const today = new Date().toISOString().slice(0,10);
          const id = Date.now().toString();
          setSessions([...sessions, { id, date: today, label:"", rows:[{ name:"", role:"" }] }]);
          setFocusSession(id);
        };
        const updateSession = (sid, patch) =>
          setSessions(sessions.map(s => s.id===sid ? {...s,...patch} : s));
        const deleteSession = (sid) =>
          setSessions(sessions.filter(s => s.id!==sid));
        const addRow = (sid) =>
          updateSession(sid, { rows:[...(sessions.find(s=>s.id===sid)?.rows||[]), { name:"", role:"" }] });
        const updateRow = (sid, ri, field, val) =>
          updateSession(sid, { rows: sessions.find(s=>s.id===sid).rows.map((r,i)=>i===ri?{...r,[field]:val}:r) });
        const deleteRow = (sid, ri) => {
          const sess = sessions.find(s=>s.id===sid);
          if (sess.rows.length <= 1) return;
          updateSession(sid, { rows: sess.rows.filter((_,i)=>i!==ri) });
        };
        const aw = { padding:"5px 8px", fontSize:12, borderRadius:5,
          border:"1px solid "+T.border, background:T.bg, color:T.text,
          fontFamily:T.sans, width:"100%" };
        const th = { padding:"7px 12px", textAlign:"left", fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600,
          color:T.muted, textTransform:"uppercase", letterSpacing:"0.07em", borderBottom:"1px solid "+T.border };

        return (
        <div>
          <Card style={{ marginBottom:"1rem" }}>
            <SectionLabel>Project details</SectionLabel>
            <div style={{ display:"grid", gridTemplateColumns:formCols(2, 220, 16), gap:"12px 16px" }}>
              <Fld label="Project name"><input value={project.name||""} onChange={e=>onChange({...project,name:e.target.value})} placeholder="Project name" style={iw}/></Fld>
              <Fld label="Project ID">
                <div>
                  <input value={project.projectId||""} onChange={e=>onChange({...project,projectId:e.target.value})}
                    placeholder="e.g. PRJ-00123" style={{ ...iw, borderColor:idTaken?T.red:undefined }}/>
                  {idTaken && <p style={{ fontSize:11, color:T.red, margin:"3px 0 0" }}>ID already used by another project</p>}
                </div>
              </Fld>
              <Fld label="Company"><input value={project.company||""} onChange={e=>onChange({...project,company:e.target.value})} placeholder="Company" style={iw}/></Fld>
              <Fld label="Contract / portfolio">
                <input value={project.contract||""} onChange={e=>onChange({...project,contract:e.target.value})}
                  placeholder="Type or select existing" list="contract-datalist" style={iw}/>
                <datalist id="contract-datalist">
                  {existingContracts.map(c=><option key={c} value={c}/>)}
                </datalist>
              </Fld>
              <Fld label="Project type">
                <select value={project.type||""} onChange={e=>onChange({...project,type:e.target.value})} style={iw}>
                  <option value="">Select type</option>{PROJ_TYPES.map(t=><option key={t}>{t}</option>)}
                </select>
              </Fld>
              <Fld label="Current phase">
                <select value={project.phase||""} onChange={e=>onChange({...project,phase:e.target.value})} style={iw}>
                  <option value="">Select phase</option>{PHASES.map(p=><option key={p}>{p}</option>)}
                </select>
              </Fld>
            </div>
            {/* The project file: back it up, replace it from a file, or delete the project */}
            <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap",
                          marginTop:16, paddingTop:12, borderTop:"1px solid "+T.border }}>
              {pendingImport ? (
                <span style={{ display:"inline-flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                  <span style={{ fontSize:12, color:T.text }}>Replace this project with {pendingImport.name}?</span>
                  <Btn variant="danger" onClick={()=>{ const f = pendingImport; setPendingImport(null); importProjectFile(f); }}>Replace</Btn>
                  <Btn onClick={()=>setPendingImport(null)}>Cancel</Btn>
                </span>
              ) : (
                <>
                  <Btn onClick={exportProject}>Export project</Btn>
                  <label style={{ display:"inline-block", cursor:"pointer" }}>
                    <span style={{ fontSize:12, padding:"7px 14px", borderRadius:6, fontWeight:500,
                      border:"1px solid "+T.border, background:T.surface,
                      color:T.text, cursor:"pointer", fontFamily:T.sans, display:"inline-block" }}>
                      Import project…
                    </span>
                    <input type="file" accept=".envproject,.json" style={{ display:"none" }}
                      onChange={e=>{ pickImport(e.target.files[0]); e.target.value=""; }}/>
                  </label>
                </>
              )}
              <span style={{ marginLeft:"auto" }}/>
              {!confirmDelete
                ? <Btn variant="danger" onClick={()=>setConfirmDelete(true)}>Delete project</Btn>
                : (
                  <span style={{ display:"inline-flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                    <span style={{ fontSize:12, color:T.red }}>Delete this project and all its entries?</span>
                    <Btn variant="danger" onClick={onDelete}>Yes, delete permanently</Btn>
                    <Btn onClick={()=>setConfirmDelete(false)}>Cancel</Btn>
                  </span>
                )
              }
            </div>
          </Card>

          {/* Workshop sessions: when the screening was held and who took part, the newest first */}
          <Card style={{ marginBottom:"1rem" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8,
                          marginBottom: sessions.length ? 12 : 0 }}>
              <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, color:T.muted,
                          letterSpacing:"0.1em", textTransform:"uppercase", margin:0 }}>Workshop sessions</p>
              <Btn onClick={addSession}>+ New session</Btn>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:"1rem" }}>
              {sessions.map((sess, si) => ({ sess, si })).reverse().map(({ sess, si }) => (
                <div key={sess.id} data-session={sess.id} style={{ border:"1px solid "+T.border, borderRadius:8, overflow:"hidden" }}>

                  {/* Session header */}
                  <div style={{ padding:"10px 14px", background:T.surface2, borderBottom:"1px solid "+T.border,
                    display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
                    <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.muted,
                      textTransform:"uppercase", letterSpacing:"0.08em", flexShrink:0 }}>Session {si+1}</span>
                    <input type="date" value={sess.date}
                      onChange={e=>updateSession(sess.id,{date:e.target.value})}
                      style={{ ...aw, width:140 }}/>
                    <input value={sess.label} placeholder="Session label (optional)"
                      onChange={e=>updateSession(sess.id,{label:e.target.value})}
                      style={{ ...aw, flex:"1 1 160px", width:"auto", minWidth:0 }}/>
                    <span style={{ fontFamily:T.mono, fontSize:10, color:T.faint, flexShrink:0 }}>
                      {sess.rows.filter(r=>r.name).length} attendee{sess.rows.filter(r=>r.name).length!==1?"s":""}
                    </span>
                    {armedDelSession===sess.id
                      ? <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
                          <span style={{ fontFamily:T.mono, fontSize:11, color:T.red }}>Are you sure?</span>
                          <Btn variant="danger" onClick={()=>{ armDelSession(null); deleteSession(sess.id); }}>Yes, delete</Btn>
                          <Btn onClick={()=>armDelSession(null)}>Cancel</Btn>
                        </div>
                      : <button type="button" onClick={()=>armDelSession(sess.id)}
                          style={{ fontSize:12, padding:"3px 8px", borderRadius:4,
                            border:"1px solid "+T.border, background:"transparent",
                            color:T.muted, cursor:"pointer" }}>Remove session</button>}
                  </div>

                  {/* Attendee table */}
                  <div style={{ overflowX:"auto" }}>
                    <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                      <thead>
                        <tr style={{ background:T.surface2 }}>
                          <th style={{ ...th, width:"45%" }}>Name</th>
                          <th style={th}>Role / Title</th>
                          <th style={{ padding:"7px 12px", width:36, borderBottom:"1px solid "+T.border }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {sess.rows.map((row, ri) => (
                          <tr key={ri}
                            style={{ borderBottom:"1px solid "+T.rowBd }}
                            onMouseEnter={e=>e.currentTarget.style.background=T.surface2}
                            onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                            <td style={{ padding:"5px 8px" }}>
                              <input value={row.name} placeholder="Full name"
                                onChange={e=>updateRow(sess.id,ri,"name",e.target.value)}
                                style={{ ...aw }}/>
                            </td>
                            <td style={{ padding:"5px 8px" }}>
                              <input value={row.role} placeholder="e.g. Environmental Engineer"
                                onChange={e=>updateRow(sess.id,ri,"role",e.target.value)}
                                style={{ ...aw }}/>
                            </td>
                            <td style={{ padding:"5px 8px", textAlign:"center" }}>
                              <button type="button" onClick={()=>deleteRow(sess.id,ri)}
                                disabled={sess.rows.length<=1} aria-label="Remove attendee"
                                style={{ fontSize:13, padding:"2px 6px", borderRadius:4,
                                  border:"1px solid "+T.border, background:"transparent",
                                  color:sess.rows.length<=1?T.faint:T.red, cursor:sess.rows.length<=1?"default":"pointer",
                                  opacity:sess.rows.length<=1?0.35:1 }}>×</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Add row */}
                  <div style={{ padding:"8px 14px", borderTop:"1px solid "+T.rowBd }}>
                    <button type="button" onClick={()=>addRow(sess.id)}
                      style={{ fontSize:11, padding:"4px 12px", borderRadius:5,
                        border:"1px solid "+T.border, background:"transparent",
                        color:T.muted, cursor:"pointer", fontFamily:T.sans }}>
                      + Add attendee
                    </button>
                  </div>

                </div>
              ))}
            </div>
          </Card>

          {/* Set-up done: on to the guide-word checklists */}
          <div style={{ display:"flex", justifyContent:"flex-end" }}>
            <Btn variant="primary" onClick={()=>setTab("screening")}>Start screening →</Btn>
          </div>
        </div>
        );
      })()}
      </div></div>
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

// ── Portfolio Overview ────────────────────────────────────────────────────────
function PortfolioView({ projects, onClose, onSelect }) {
  const fmtKg = kg => kg>=1000?(kg/1000).toFixed(1)+" t CO2e":kg>0?Math.round(kg)+" kg CO2e":"--";
  const fmtSc = v => v>=1000?(v/1000).toFixed(1)+"t":Math.round(v)+"kg";
  const [activeContract, setActiveContract] = useState("__all__");

  const contractMap = {};
  projects.forEach(p => {
    const key = (p.contract||"").trim() || "__none__";
    if (!contractMap[key]) contractMap[key] = [];
    contractMap[key].push(p);
  });
  const contractGroups = Object.entries(contractMap).sort(([a],[b]) =>
    a==="__none__" ? 1 : b==="__none__" ? -1 : a.localeCompare(b)
  );
  const visibleGroups = activeContract==="__all__"
    ? contractGroups
    : contractGroups.filter(([k])=>k===activeContract);
  const allAspects = projects.flatMap(p=>p.aspects||[]);
  const allOpps    = projects.flatMap(p=>p.opportunities||p.opps||[]);
  const totalGhg   = allOpps.reduce((s,o)=>{const g=calcGhgTotal(o);return s+(g||0);},0);
  const allFpProj  = projects.filter(p=>p.footprintSummary);
  const totalFp    = allFpProj.reduce((s,p)=>s+(Number(p.footprintSummary.combined)||0),0);
  const totalFpNP  = allFpProj.reduce((s,p)=>s+(Number(p.footprintSummary.npTotal)||0),0);
  const totalFpRP  = allFpProj.reduce((s,p)=>s+(Number(p.footprintSummary.rpTotal)||0),0);
  const fmtFPH = v => Number(v).toFixed(3)+" tCO₂e";

  const MiniDonut = ({ segments, size=52, strokeW=9 }) => {
    const r=(size-strokeW)/2; const circ=2*Math.PI*r;
    const total=segments.reduce((s,g)=>s+g.v,0)||1;
    let offset=0;
    return (
      <svg width={size} height={size} style={{ transform:"rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--border)" strokeWidth={strokeW}/>
        {segments.map((g,i)=>{
          const len=(g.v/total)*circ;
          const el=<circle key={i} cx={size/2} cy={size/2} r={r} fill="none"
            stroke={g.c} strokeWidth={strokeW} strokeDasharray={len+" "+(circ-len)}
            strokeDashoffset={-offset} strokeLinecap="butt"/>;
          offset+=len; return el;
        })}
      </svg>
    );
  };

  const ProjectCard = ({ p }) => {
    const asp=p.aspects||[]; const opp=p.opportunities||p.opps||[];
    const sig=asp.filter(a=>calcSig(a)==="SIGNIFICANT").length;
    const watch=asp.filter(a=>calcSig(a)==="MEDIUM").length;
    const low=asp.filter(a=>calcSig(a)==="Low").length;
    const openN=asp.filter(a=>a.status==="Action").length;
    const inProg=0;
    const closed=asp.filter(a=>a.status==="Info").length;
    const hi=opp.filter(o=>oppQuadrant(o).label==="Quick win").length;
    const tot=asp.length;
    const unsc=tot-sig-watch-low;   // no significance yet: not scored and no legal / stakeholder flag
    return (
      <div {...clickable(()=>{onSelect(p.id);onClose();}, "Open project "+(p.name||"Unnamed"))}
        style={{ background:"var(--surface)",border:"1px solid var(--border)",borderRadius:10,
                 padding:"14px 16px",cursor:"pointer",transition:"border-color 0.15s",
                 display:"grid",gridTemplateColumns:"1fr auto",gap:"12px 20px",alignItems:"start" }}
        onMouseEnter={e=>e.currentTarget.style.borderColor="var(--teal-bd)"}
        onMouseLeave={e=>e.currentTarget.style.borderColor="var(--border)"}>
        <div>
          <div style={{ display:"flex",alignItems:"baseline",gap:10,marginBottom:8,flexWrap:"wrap" }}>
            <span style={{ fontSize:14,fontWeight:600,color:"var(--text)" }}>{p.name||"Unnamed"}</span>
            {p.projectId&&<span style={{ fontFamily:"var(--mono,monospace)",fontSize:10,color:"var(--faint)" }}>{p.projectId}</span>}
            {p.company&&<span style={{ fontSize:12,color:"var(--muted)" }}>{p.company}</span>}
            <div style={{ display:"flex",gap:5,marginLeft:"auto" }}>
              {p.type&&<span style={{ fontSize:TYPE.data,padding:"2px 7px",borderRadius:3,background:"var(--slate-bg)",color:"var(--slate)",border:"1px solid var(--slate-bd)" }}>{p.type}</span>}
              {p.phase&&<span style={{ fontSize:TYPE.data,padding:"2px 7px",borderRadius:3,background:"var(--blue-bg)",color:"var(--blue)",border:"1px solid var(--blue-bd)" }}>{p.phase}</span>}
            </div>
          </div>
          <div style={{ marginBottom:10 }}>
            <div style={{ display:"flex",justifyContent:"space-between",marginBottom:4 }}>
              <span style={{ fontSize:10,color:"var(--muted)",fontWeight:500 }}>Significance</span>
              <span style={{ fontSize:10,color:"var(--faint)" }}>{tot} aspect{tot!==1?"s":""}</span>
            </div>
            {tot>0?<div style={{ display:"flex",height:7,borderRadius:4,overflow:"hidden",gap:"1px" }}>
              {sig>0&&<div style={{ flex:sig,background:"var(--red-bd)",minWidth:4 }} title={"Significant: "+sig}/>}
              {watch>0&&<div style={{ flex:watch,background:"var(--amber-bd)",minWidth:4 }} title={"Watch: "+watch}/>}
              {low>0&&<div style={{ flex:low,background:"var(--green-bd)",minWidth:4 }} title={"Low: "+low}/>}
              {unsc>0&&<div style={{ flex:unsc,background:"var(--border)",minWidth:4 }} title={"Not scored: "+unsc}/>}
            </div>:<div style={{ height:7,borderRadius:4,background:"var(--border)" }}/>}
            <div style={{ display:"flex",gap:8,marginTop:5,flexWrap:"wrap" }}>
              {[{l:"Sig",v:sig,bg:"var(--red-bg)",c:"var(--red)",bd:"var(--red-bd)"},
                {l:"Medium",v:watch,bg:"var(--amber-bg)",c:"var(--amber)",bd:"var(--amber-bd)"},
                {l:"Low",v:low,bg:"var(--green-bg)",c:"var(--green)",bd:"var(--green-bd)"},
                ...(unsc>0?[{l:"Not scored",v:unsc,bg:"var(--surface2)",c:"var(--muted)",bd:"var(--border)"}]:[])].map(({l,v,bg,c,bd})=>(
                <span key={l} style={{ fontSize:10,display:"inline-flex",alignItems:"center",gap:3,
                                       padding:"1px 6px",borderRadius:3,background:bg,color:c,border:"1px solid "+bd }}>
                  {l} <strong style={{ fontWeight:700 }}>{v}</strong>
                </span>
              ))}
            </div>
          </div>
          {opp.length>0&&<div style={{ display:"flex",gap:8,alignItems:"center",marginBottom:p.footprintSummary?6:0 }}>
            <span style={{ fontSize:10,color:"var(--muted)",fontWeight:500 }}>Opportunities:</span>
            <span style={{ fontSize:10,color:"var(--muted)" }}>Total <strong style={{ color:"var(--text)" }}>{opp.length}</strong></span>
            <span style={{ fontSize:10,color:"var(--muted)",display:"flex",alignItems:"center",gap:3 }}>
              <span style={{ width:7,height:7,borderRadius:"50%",background:"var(--green)",display:"inline-block" }}/>
              Quick wins <strong style={{ color:"var(--text)" }}>{hi}</strong>
            </span>
          </div>}
          {p.footprintSummary && (() => {
            const fp  = p.footprintSummary;
            const tot = Number(fp.combined || 0);
            const np  = Number(fp.npTotal  || 0);
            const rp  = Number(fp.rpTotal  || 0);
            const fmtF = v => Number(v).toFixed(3);
            const npPct = tot > 0 ? Math.max(0,Math.min(100,(np/tot)*100)) : 0;
            const rpPct = tot > 0 ? Math.max(0,Math.min(100,(rp/tot)*100)) : 0;
            const d = fp.date ? new Date(fp.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "";
            const mto = Number(fp.mtoTotal || 0), mel = Number(fp.melTotal || 0), man = Number(fp.manualTotal || 0);
            return (
              <div style={{ padding:"8px 10px", borderRadius:6,
                border:"1px solid var(--teal-bd)", background:"var(--teal-bg)" }}>
                <div style={{ display:"flex", alignItems:"baseline", gap:8, marginBottom:5 }}>
                  <span style={{ fontSize:TYPE.data, fontWeight:700, color:"var(--teal-dk)",
                    fontFamily:"var(--mono)", textTransform:"uppercase", letterSpacing:"0.07em" }}>
                    {fp.scope || "Scope 3 Cat 1"}
                  </span>
                  <span style={{ fontFamily:"var(--mono)", fontSize:13, fontWeight:700, color:"var(--teal-dk)" }}>
                    {fmtF(tot)} tCO₂e
                  </span>
                  {d && <span style={{ fontSize:TYPE.data, color:"var(--teal)", opacity:0.7, marginLeft:"auto" }}>{d}</span>}
                </div>
                <div style={{ display:"flex", height:5, borderRadius:3, overflow:"hidden", background:"var(--border)" }}>
                  <div style={{ width:npPct+"%", background:"var(--teal)" }} />
                  <div style={{ width:rpPct+"%", background:"var(--blue)" }} />
                </div>
                <div style={{ display:"flex", gap:10, marginTop:4 }}>
                  {np > 0 && <span style={{ fontSize:TYPE.data, color:"var(--teal)" }}>NP {fmtF(np)}</span>}
                  {rp > 0 && <span style={{ fontSize:TYPE.data, color:"var(--blue)" }}>RP {fmtF(rp)}</span>}
                </div>
                {(mto !== 0 || mel !== 0) && (
                  <div style={{ display:"flex", gap:10, marginTop:3 }}>
                    <span style={{ fontSize:TYPE.data, color:"var(--teal-dk)" }}>MTO {fmtF(mto)}</span>
                    <span style={{ fontSize:TYPE.data, color:"var(--blue)" }}>MEL {fmtF(mel)}</span>
                    {man !== 0 && <span style={{ fontSize:TYPE.data, color:"var(--purple)" }}>Manual {fmtF(man)}</span>}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        {tot>0&&(
          <div style={{ display:"flex",flexDirection:"column",alignItems:"center",gap:4,minWidth:60 }}>
            <div style={{ position:"relative" }}>
              <MiniDonut segments={[{v:openN,c:"var(--red)"},{v:inProg,c:"var(--amber)"},{v:closed,c:"var(--green)"}]}/>
              <div style={{ position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column" }}>
                <span style={{ fontSize:11,fontWeight:700,color:"var(--text)",lineHeight:1 }}>{tot}</span>
              </div>
            </div>
            <span style={{ fontSize:TYPE.data,color:"var(--faint)",textAlign:"center" }}>aspects</span>
          </div>
        )}
      </div>
    );
  };

  const ContractSection = ({ contractKey, ps }) => {
    const asp=ps.flatMap(p=>p.aspects||[]);
    const opp=ps.flatMap(p=>p.opportunities||p.opps||[]);
    const sig=asp.filter(a=>calcSig(a)==="SIGNIFICANT").length;
    const watch=asp.filter(a=>calcSig(a)==="MEDIUM").length;
    const low=asp.filter(a=>calcSig(a)==="Low").length;
    const unsc=asp.length-sig-watch-low;   // no significance yet
    const openN=asp.filter(a=>a.status==="Action").length;
    const inP=0;
    const cls=asp.filter(a=>a.status==="Info").length;
    const oppQuadDefs = [
      {key:"Quick win",    l:"Quick win",    bg:"var(--green-bg)", c:"var(--green)",  bd:"var(--green-bd)"},
      {key:"Pursue",       l:"Pursue",       bg:"var(--purple-bg)",c:"var(--purple)", bd:"var(--purple-bd)"},
      {key:"Plan",         l:"Plan",         bg:"var(--blue-bg)",  c:"var(--blue)",   bd:"var(--blue-bd)"},
      {key:"Deprioritize", l:"Deprioritize", bg:"var(--slate-bg)", c:"var(--slate)",  bd:"var(--slate-bd)"},
      {key:"Not scored",   l:"Not scored",   bg:"var(--surface2)", c:"var(--muted)",  bd:"var(--border)"},
    ];
    const oppQuadCounts = opp.reduce((m,o)=>{ const l=oppQuadrant(o).label; m[l]=(m[l]||0)+1; return m; }, {});
    const oppQuad = oppQuadDefs.map(d=>({...d, v:oppQuadCounts[d.key]||0}));
    const ghg=opp.reduce((s,o)=>{const g=calcGhgTotal(o);return s+(g||0);},0);
    const sc=calcPortfolioScopeSavings(opp);
    const fpProjects=ps.filter(p=>p.footprintSummary);
    const fpTotal=fpProjects.reduce((s,p)=>s+(Number(p.footprintSummary.combined)||0),0);
    const fpNP=fpProjects.reduce((s,p)=>s+(Number(p.footprintSummary.npTotal)||0),0);
    const fpRP=fpProjects.reduce((s,p)=>s+(Number(p.footprintSummary.rpTotal)||0),0);
    const fmtFP=v=>Number(v).toFixed(3)+" tCO₂e";
    return (
      <div style={{ marginBottom:"2rem" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:"0.75rem",
                       paddingBottom:8,borderBottom:"2px solid var(--border)" }}>
          <h2 style={{ margin:0,fontSize:14,fontWeight:600,color:"var(--text)" }}>
            {contractKey==="__none__"?"No contract assigned":contractKey}
          </h2>
          <span style={{ fontSize:11,color:"var(--faint)" }}>{ps.length} project{ps.length!==1?"s":""}</span>
          <span style={{ fontSize:11,color:"var(--faint)" }}>&middot;</span>
          <span style={{ fontSize:11,color:"var(--faint)" }}>{asp.length} aspect{asp.length!==1?"s":""}</span>
          <span style={{ fontSize:11,color:"var(--faint)" }}>&middot;</span>
          <span style={{ fontSize:11,color:"var(--faint)" }}>{opp.length} opportunit{opp.length!==1?"ies":"y"}</span>
          {ghg>0&&<span style={{ marginLeft:"auto",fontFamily:"var(--mono)",fontSize:12,fontWeight:500,color:"var(--teal-dk)" }}>{fmtKg(ghg)}</span>}
        </div>

        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px 16px",marginBottom:"1rem" }}>
          {/* Aspects bar */}
          <div style={{ background:"var(--surface)",border:"1px solid var(--border)",borderRadius:8,padding:"12px 14px" }}>
            <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}>
              <span style={{ fontSize:11,fontWeight:500,color:"var(--muted)" }}>Aspects — significance</span>
              <span style={{ fontSize:10,color:"var(--faint)" }}>{asp.length} total</span>
            </div>
            {asp.length>0?<>
              <div style={{ display:"flex",height:8,borderRadius:4,overflow:"hidden",gap:"1px",marginBottom:6 }}>
                {sig>0&&<div style={{ flex:sig,background:"var(--red-bd)",minWidth:4 }}/>}
                {watch>0&&<div style={{ flex:watch,background:"var(--amber-bd)",minWidth:4 }}/>}
                {low>0&&<div style={{ flex:low,background:"var(--green-bd)",minWidth:4 }}/>}
                {unsc>0&&<div style={{ flex:unsc,background:"var(--border)",minWidth:2 }}/>}
              </div>
              <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:6 }}>
                {[{l:"Significant",v:sig,bg:"var(--red-bg)",c:"var(--red)",bd:"var(--red-bd)"},
                  {l:"Medium",v:watch,bg:"var(--amber-bg)",c:"var(--amber)",bd:"var(--amber-bd)"},
                  {l:"Low",v:low,bg:"var(--green-bg)",c:"var(--green)",bd:"var(--green-bd)"},
                  {l:"Not scored",v:unsc,bg:"var(--surface2)",c:"var(--muted)",bd:"var(--border)"}].filter(x=>x.v>0).map(({l,v,bg,c,bd})=>(
                  <span key={l} style={{ fontSize:10,padding:"1px 6px",borderRadius:3,background:bg,color:c,border:"1px solid "+bd }}>
                    {l} <strong>{v}</strong>
                  </span>
                ))}
              </div>
              <div style={{ display:"flex",height:6,borderRadius:3,overflow:"hidden",gap:"1px",marginBottom:5 }}>
                {openN>0&&<div style={{ flex:openN,background:"var(--red-bd)",minWidth:3 }}/>}
                {inP>0&&<div style={{ flex:inP,background:"var(--amber-bd)",minWidth:3 }}/>}
                {cls>0&&<div style={{ flex:cls,background:"var(--green-bd)",minWidth:3 }}/>}
              </div>
              <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
                {[{l:"Action",v:openN,c:"var(--red)"},{l:"Info",v:cls,c:"var(--green)"}].filter(x=>x.v>0).map(({l,v,c})=>(
                  <span key={l} style={{ fontSize:10,color:"var(--muted)",display:"flex",alignItems:"center",gap:4 }}>
                    <span style={{ width:7,height:7,borderRadius:"50%",background:c,display:"inline-block" }}/>{l} <strong style={{ color:"var(--text)" }}>{v}</strong>
                  </span>
                ))}
              </div>
            </>:<span style={{ fontSize:11,color:"var(--muted)",fontStyle:"italic" }}>No aspects yet</span>}
          </div>

          {/* Opportunities bar */}
          <div style={{ background:"var(--surface)",border:"1px solid var(--border)",borderRadius:8,padding:"12px 14px" }}>
            <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}>
              <span style={{ fontSize:11,fontWeight:500,color:"var(--muted)" }}>Opportunities — priority</span>
              <span style={{ fontSize:10,color:"var(--faint)" }}>{opp.length} total</span>
            </div>
            {opp.length>0?<>
              <div style={{ display:"flex",height:8,borderRadius:4,overflow:"hidden",gap:"1px",marginBottom:6 }}>
                {oppQuad.filter(x=>x.v>0).map(x=>(
                  <div key={x.l} style={{ flex:x.v,background:x.bd,minWidth:4 }}/>
                ))}
              </div>
              <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:6 }}>
                {oppQuad.filter(x=>x.v>0).map(({l,v,bg,c,bd})=>(
                  <span key={l} style={{ fontSize:10,padding:"1px 6px",borderRadius:3,background:bg,color:c,border:"1px solid "+bd }}>
                    {l} <strong>{v}</strong>
                  </span>
                ))}
              </div>
              {(sc.s1+sc.s2+sc.s3)>0&&(
                <div style={{ display:"flex",gap:10,flexWrap:"wrap" }}>
                  {[{l:"S1",v:sc.s1,c:"var(--red)"},{l:"S2",v:sc.s2,c:"var(--blue)"},{l:"S3",v:sc.s3,c:"var(--teal)"}].filter(x=>x.v>0).map(({l,v,c})=>(
                    <span key={l} style={{ fontSize:11,color:c,fontFamily:"var(--mono)" }}>
                      {l}: <strong>{fmtSc(v)}</strong>
                    </span>
                  ))}
                </div>
              )}
            </>:<span style={{ fontSize:11,color:"var(--muted)",fontStyle:"italic" }}>No opportunities yet</span>}
          </div>
        </div>

        {fpProjects.length > 0 && (
          <div style={{ background:"var(--surface)", border:"1px solid var(--cat-green-bd)",
            borderRadius:8, padding:"12px 14px", marginBottom:"1rem" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
              <span style={{ fontSize:10, fontWeight:700, color:"var(--cat-green-hd)",
                fontFamily:"var(--mono)", textTransform:"uppercase", letterSpacing:"0.08em" }}>
                Material CO₂ Footprint
              </span>
              <span style={{ fontFamily:"var(--mono)", fontSize:16, fontWeight:700, color:"var(--cat-green-hd)" }}>
                {fmtFP(fpTotal)}
              </span>
              <span style={{ fontSize:10, color:"var(--cat-green-tx)", opacity:0.7 }}>
                {fpProjects.length}/{ps.length} project{ps.length!==1?"s":""} with footprint
              </span>
            </div>
            <div style={{ display:"flex", height:8, borderRadius:4, overflow:"hidden", background:"var(--border)", marginBottom:6 }}>
              {fpTotal>0&&<>
                <div style={{ width:Math.min(100,(fpNP/fpTotal)*100)+"%", background:"var(--teal)", transition:"width 0.5s" }}/>
                <div style={{ width:Math.min(100,(fpRP/fpTotal)*100)+"%", background:"var(--blue)", transition:"width 0.5s" }}/>
              </>}
            </div>
            <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
              <span style={{ fontSize:10, display:"flex", alignItems:"center", gap:5, color:"var(--muted)" }}>
                <span style={{ width:10,height:10,borderRadius:2,background:"var(--teal)",display:"inline-block" }}/>
                NP <strong style={{ color:"var(--teal)", fontFamily:"var(--mono)" }}>{fmtFP(fpNP)}</strong>
              </span>
              <span style={{ fontSize:10, display:"flex", alignItems:"center", gap:5, color:"var(--muted)" }}>
                <span style={{ width:10,height:10,borderRadius:2,background:"var(--blue)",display:"inline-block" }}/>
                RP <strong style={{ color:"var(--blue)", fontFamily:"var(--mono)" }}>{fmtFP(fpRP)}</strong>
              </span>
            </div>
          </div>
        )}

        <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:10 }}>
          {ps.map(p=><ProjectCard key={p.id} p={p}/>)}
        </div>
      </div>
    );
  };

  return (
    <div style={{ padding:"1.5rem 1.75rem",background:"var(--bg)",minHeight:"100%",fontFamily:"var(--sans,system-ui)" }}>
      <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"1rem" }}>
        <div>
          <h1 style={{ margin:"0 0 3px",fontSize:18,fontWeight:700,color:"var(--text)" }}>Portfolio overview</h1>
          <p style={{ margin:0,fontSize:12,color:"var(--muted)" }}>
            {projects.length} project{projects.length!==1?"s":""} &middot; {allAspects.length} aspects &middot; {allOpps.length} opportunities
            {totalGhg>0&&<span style={{ marginLeft:12,color:"var(--teal-dk)",fontFamily:"var(--mono)",fontWeight:500 }}>{fmtKg(totalGhg)}</span>}
          </p>
          {totalFp>0&&(
            <div style={{ display:"flex",alignItems:"center",gap:10,marginTop:6,flexWrap:"wrap" }}>
              <span style={{ fontSize:10,fontWeight:700,color:"var(--cat-green-hd)",fontFamily:"var(--mono)",
                textTransform:"uppercase",letterSpacing:"0.07em" }}>Material CO₂ footprint:</span>
              <span style={{ fontFamily:"var(--mono)",fontSize:14,fontWeight:700,color:"var(--cat-green-hd)" }}>{fmtFPH(totalFp)}</span>
              <span style={{ fontSize:10,padding:"2px 10px",borderRadius:10,background:"var(--teal-bg)",color:"var(--teal)",border:"1px solid var(--teal-bd)" }}>NP {fmtFPH(totalFpNP)}</span>
              <span style={{ fontSize:10,padding:"2px 10px",borderRadius:10,background:"var(--blue-bg)",color:"var(--blue)",border:"1px solid var(--blue-bd)" }}>RP {fmtFPH(totalFpRP)}</span>
              <span style={{ fontSize:10,color:"var(--faint)" }}>{allFpProj.length}/{projects.length} projects</span>
            </div>
          )}
        </div>
        <button onClick={onClose} style={{ padding:"6px 14px",borderRadius:6,border:"1px solid var(--border)",background:"transparent",color:"var(--muted)",cursor:"pointer",fontSize:12 }}>Close</button>
      </div>

      {/* Contract filter tabs */}
      {contractGroups.length > 1 && (
        <div style={{ display:"flex",gap:0,flexWrap:"wrap",marginBottom:"1.25rem",
                      borderBottom:"2px solid var(--border)" }}>
          {[["__all__","All contracts"],...contractGroups.map(([k])=>[k,k==="__none__"?"No contract":k])].map(([key,label])=>(
            <button key={key} onClick={()=>setActiveContract(key)}
              style={{ padding:"7px 16px",fontSize:12,fontWeight:500,cursor:"pointer",
                       border:"none",background:"transparent",fontFamily:"var(--sans,system-ui)",
                       borderBottom:"2px solid "+(activeContract===key?"var(--teal)":"transparent"),
                       marginBottom:"-2px",color:activeContract===key?"var(--teal)":"var(--muted)" }}>
              {label}
              {key!=="__all__"&&<span style={{ marginLeft:6,fontSize:10,color:"var(--faint)" }}>
                ({(contractMap[key]||[]).length})
              </span>}
            </button>
          ))}
        </div>
      )}

      {visibleGroups.map(([key,ps])=>(
        <ContractSection key={key} contractKey={key} ps={ps}/>
      ))}

      {allAspects.filter(a=>calcSig(a)==="SIGNIFICANT").length>0&&(
        <div style={{ marginTop:"0.5rem" }}>
          <h2 style={{ fontSize:13,fontWeight:600,margin:"0 0 0.6rem",color:"var(--muted)",textTransform:"uppercase",letterSpacing:"0.06em" }}>
            Significant aspects ({allAspects.filter(a=>calcSig(a)==="SIGNIFICANT").length})
          </h2>
          <div style={{ background:"var(--surface)",borderRadius:8,border:"1px solid var(--border)",overflow:"hidden" }}>
            <table style={{ width:"100%",borderCollapse:"collapse",fontSize:12 }}>
              <thead><tr style={{ background:"var(--surface2)" }}>
                {["Contract","Project","ID","Ref","Aspect","Score","Phase","Status"].map(h=>(
                  <th key={h} style={{ padding:"8px 12px",textAlign:"left",fontSize:TYPE.data,fontWeight:600,color:"var(--muted)",borderBottom:"1px solid var(--border)",textTransform:"uppercase",letterSpacing:"0.07em",whiteSpace:"nowrap" }}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {projects.flatMap(p=>(p.aspects||[]).filter(a=>calcSig(a)==="SIGNIFICANT").map(a=>({...a,_proj:p}))).map((a,i)=>{
                  const score=calcScore(a);
                  return(
                    <tr key={i} style={{ borderBottom:"1px solid var(--row-bd)",borderLeft:"3px solid var(--red-bd)" }}>
                      <td style={{ padding:"8px 12px",fontSize:11,color:"var(--faint)" }}>{a._proj.contract||"--"}</td>
                      <td style={{ padding:"8px 12px",fontSize:11,color:"var(--muted)" }}>{a._proj.name||"Unnamed"}</td>
                      <td style={{ padding:"8px 12px" }}><span style={{ fontFamily:"monospace",fontSize:10,color:"var(--faint)" }}>{a._proj.projectId||"--"}</span></td>
                      <td style={{ padding:"8px 12px" }}><span style={{ fontSize:10,fontWeight:600,color:"var(--teal)" }}>{a.ref}</span></td>
                      <td style={{ padding:"8px 12px",fontWeight:500,color:"var(--text)",maxWidth:180 }}><div style={{ overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }} title={a.aspect}>{a.aspect||"--"}</div></td>
                      <td style={{ padding:"8px 12px",fontWeight:700,color:"var(--red)",whiteSpace:"nowrap" }}>{score!==null?score:"--"}</td>
                      <td style={{ padding:"8px 12px" }}><span style={{ fontSize:TYPE.data,padding:"2px 5px",borderRadius:3,background:"var(--slate-bg)",color:"var(--slate)" }}>{a.phase||"--"}</span></td>
                      <td style={{ padding:"8px 12px" }}><span style={{ fontSize:TYPE.data,padding:"2px 5px",borderRadius:3,background:"var(--red-bg)",color:"var(--red)" }}>{a.status||"Open"}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


function Sidebar({ projects, activeId, onSelect, onNew, isDark, onToggleTheme, zoom, onZoom, onDuplicate,
                    onPortfolio, portfolioActive, onLegalRefs, legalRefsActive }) {
  // In a narrow window (the side pane) the sidebar starts as its 40 px rail and folds away again after
  // a project is picked, so the project keeps the width
  const narrow = () => typeof window !== "undefined" && window.innerWidth < 760;
  const [collapsed, setCollapsed] = useState(narrow);
  useEffect(() => {
    let was = narrow();
    const onResize = () => { const n = narrow(); if (n !== was) { was = n; setCollapsed(n); } };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const pick = id => { onSelect(id); if (narrow()) setCollapsed(true); };
  const create = () => { onNew(); if (narrow()) setCollapsed(true); };
  if (collapsed) return (
    <div style={{ width:40, flexShrink:0, background:T.sbBg, display:"flex", flexDirection:"column",
                   height:"100%", alignItems:"center", paddingTop:12, gap:8 }}>
      <div style={{ width:24, height:24, background:T.teal, borderRadius:4, display:"flex", alignItems:"center",
                     justifyContent:"center", flexShrink:0, marginBottom:4 }}>
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
          <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.5"/>
          <path d="M7 4v3.5l2 1.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </div>
      <button className="hit" onClick={()=>setCollapsed(false)} title="Expand sidebar" aria-label="Expand sidebar"
        style={{ background:"transparent", border:"none", cursor:"pointer", color:T.sbMuted,
                 fontSize:16, lineHeight:1, padding:"6px 8px" }}>
        ›
      </button>
      <button type="button" className="hit" onClick={onNew} title="New project" aria-label="New project"
        style={{ width:26, height:26, display:"flex", alignItems:"center", justifyContent:"center", padding:0,
                 background:T.teal, border:"none", borderRadius:"50%", cursor:"pointer", color:"#fff" }}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M6 1.5v9M1.5 6h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        </svg>
      </button>
    </div>
  );
  return (
    <div style={{ width:215, flexShrink:0, background:T.sbBg, display:"flex", flexDirection:"column", height:"100%" }}>
      <div style={{ padding:"16px 16px 12px", borderBottom:"1px solid "+T.sbBd }}>
        <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:10 }}>
          <div style={{ width:26, height:26, background:T.teal, borderRadius:5, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="7" cy="7" r="5.5" stroke="white" strokeWidth="1.5"/>
              <path d="M7 4v3.5l2 1.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
          <div style={{ flex:1 }}>
            <p style={{ fontFamily:T.mono, fontSize:11, fontWeight:500, color:T.sbText, margin:0, letterSpacing:"0.05em" }}>ENV·ASPECTS</p>
            <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.sbFaint, margin:0, letterSpacing:"0.07em" }}>TOOLKIT</p>
          </div>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme}/>
          <button className="hit" onClick={()=>setCollapsed(true)} title="Collapse sidebar"
            style={{ background:"transparent", border:"none", cursor:"pointer", color:T.sbFaint,
                     fontSize:16, lineHeight:1, padding:"6px 8px", marginLeft:2 }}>
            ‹
          </button>
        </div>
        {/* A project starts here, so its button leads the sidebar */}
        <button type="button" onClick={create}
          style={{ width:"100%", marginTop:8, padding:"8px 10px", borderRadius:5, border:"none",
                   background:T.teal, color:"#fff", fontFamily:"var(--sans,system-ui)", fontSize:12, fontWeight:600,
                   cursor:"pointer" }}>
          + New project
        </button>
        <button onClick={onPortfolio}
          style={{ width:"100%", marginTop:10, padding:"6px 10px", borderRadius:5,
                   border:"1px solid "+(portfolioActive?"var(--teal-bd)":"var(--sb-bd)"),
                   background:portfolioActive?"var(--teal)":"transparent",
                   color:portfolioActive?"#fff":"var(--sb-muted)",
                   fontFamily:"var(--sans,system-ui)", fontSize:11, fontWeight:500,
                   cursor:"pointer", display:"flex", alignItems:"center", gap:6, justifyContent:"center" }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="1" y="1" width="6" height="6" rx="1"/><rect x="9" y="1" width="6" height="6" rx="1"/>
            <rect x="1" y="9" width="6" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" rx="1"/>
          </svg>
          Portfolio overview
        </button>
        <button onClick={onLegalRefs}
          style={{ width:"100%", marginTop:6, padding:"6px 10px", borderRadius:5,
                   border:"1px solid "+(legalRefsActive?"var(--teal-bd)":"var(--sb-bd)"),
                   background:legalRefsActive?"var(--teal)":"transparent",
                   color:legalRefsActive?"#fff":"var(--sb-muted)",
                   fontFamily:"var(--sans,system-ui)", fontSize:11, fontWeight:500,
                   cursor:"pointer", display:"flex", alignItems:"center", gap:6, justifyContent:"center" }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M4 1.5h6l3 3v10a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Z"/>
            <path d="M6 8h4M6 10.5h4M6 5.5h1.5"/>
          </svg>
          Legal references
        </button>
      </div>
      <div style={{ flex:1, overflowY:"auto", padding:"10px 8px" }}>
        <p style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, color:T.sbFaint, letterSpacing:"0.1em", textTransform:"uppercase", margin:"0 8px 8px" }}>
          Projects ({projects.length})
        </p>
        {projects.length === 0 && <p style={{ fontFamily:T.mono, fontSize:10, color:T.sbFaint, padding:"0 8px", fontStyle:"italic" }}>No projects yet</p>}
        {projects.map(p => {
          const sigC    = (p.aspects||[]).filter(a=>calcSig(a)==="SIGNIFICANT").length;
          const isActive = p.id === activeId;
          return (
            <div key={p.id} style={{ position:"relative", marginBottom:1 }}
              onMouseEnter={e=>{ const btn=e.currentTarget.querySelector(".dup-btn"); if(btn)btn.style.opacity="1"; }}
              onMouseLeave={e=>{ const btn=e.currentTarget.querySelector(".dup-btn"); if(btn)btn.style.opacity="0.35"; }}>
              {/* the right padding keeps the name and its badge clear of the duplicate button laid over the row */}
              <button onClick={()=>pick(p.id)}
                style={{ width:"100%", textAlign:"left", padding:"8px 36px 8px 10px", borderRadius:6,
                         cursor:"pointer", fontFamily:T.sans, border:"1px solid transparent",
                         background: isActive ? T.sbBg2 : "transparent",
                         borderColor: isActive ? T.sbBd : "transparent" }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:6 }}>
                  <span style={{ fontSize:12, fontWeight:isActive?600:400, color:isActive?T.sbText:T.sbMuted,
                                 overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                    {p.name || <span style={{ color:T.sbFaint, fontStyle:"italic" }}>Unnamed project</span>}
                  </span>
                  {sigC>0 && <span style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:500, padding:"1px 5px",
                                            borderRadius:3, background:T.sbSig, color:T.sbSigTx, flexShrink:0 }}>{sigC}</span>}
                </div>
                <p style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.sbFaint, margin:"2px 0 0",
                            overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {p.type||"No type"} · {(p.aspects||[]).length} aspects
                </p>
              </button>
              <button className="dup-btn" onClick={e=>{ e.stopPropagation(); onDuplicate(p.id); }}
                title="Duplicate project" aria-label={"Duplicate project "+(p.name||"Unnamed")}
                onFocus={e=>{ e.currentTarget.style.opacity="1"; }}
                onBlur={e=>{ e.currentTarget.style.opacity="0.35"; }}
                style={{ position:"absolute", top:"50%", right:6, transform:"translateY(-50%)",
                         opacity:0.35, transition:"opacity 0.15s",
                         background:T.sbBg2, border:"1px solid "+T.sbBd, borderRadius:4,
                         padding:"3px 6px", cursor:"pointer", fontSize:11, color:T.sbMuted }}>
                ⧉
              </button>
            </div>
          );
        })}
      </div>
      <div style={{ padding:"8px", borderTop:"1px solid "+T.sbBd }}>
        <div style={{ display:"flex", gap:4 }}>
          {[[0.8,"80"],[0.9,"90"],[1.0,"100"],[1.1,"110"],[1.2,"120"]].map(([val,label]) => (
            <button key={val} onClick={()=>onZoom(val)} title={"Zoom "+label+"%"}
              style={{ flex:1, padding:"4px 0", fontSize:10,
                       fontFamily:T.mono, fontWeight:500, cursor:"pointer", borderRadius:4,
                       border:"1px solid "+(Math.abs(zoom-val)<0.01?T.teal:"var(--sb-bd)"),
                       background:Math.abs(zoom-val)<0.01?T.teal:"transparent",
                       color:Math.abs(zoom-val)<0.01?"#fff":"var(--sb-muted)" }}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}


// ── COR Lookup ───────────────────────────────────────────────────────────────
const COR_LOOKUP = [
  {code:"BCA",cat:"Architect",desc:"Wall/Cladding",ef:13},{code:"BCB",cat:"Architect",desc:"Floor",ef:13},
  {code:"BCC",cat:"Architect",desc:"Roof",ef:13},{code:"BCD",cat:"Architect",desc:"Doors & windows",ef:13},
  {code:"BCE",cat:"Architect",desc:"Furniture & interior",ef:13},{code:"BCF",cat:"Architect",desc:"Signs",ef:13},
  {code:"BCG",cat:"Architect",desc:"Insulation",ef:13},{code:"BCH",cat:"Architect",desc:"Prefabricated modules",ef:13},
  {code:"BCZ",cat:"Architect",desc:"Other Architecture & Building Bulk",ef:13},
  {code:"BJA",cat:"Instrument",desc:"Instrument",ef:24},{code:"BJB",cat:"Instrument",desc:"Instrument valves",ef:7.2},
  {code:"BJCA",cat:"Instrument",desc:"Group 1 - Instrument Cables",ef:6.8},{code:"BJCB",cat:"Instrument",desc:"Group 2 - Instrument Cables",ef:6.8},
  {code:"BJCC",cat:"Instrument",desc:"Group 3 - Instrument Cables",ef:6.8},{code:"BJCD",cat:"Instrument",desc:"Group 4 - Instrument Cables",ef:6.8},
  {code:"BJCE",cat:"Instrument",desc:"Group 5 - Instrument Cables",ef:6.8},{code:"BJCF",cat:"Instrument",desc:"Group 6 - Instrument Cables",ef:6.8},
  {code:"BTCA",cat:"Instrument",desc:"Group 1 - Coaxial Cables",ef:6.8},{code:"BTCB",cat:"Instrument",desc:"Group 2 - CCTV Cables",ef:6.8},
  {code:"BTCC",cat:"Instrument",desc:"Group 3 - Optical Cables",ef:6.8},{code:"BTCD",cat:"Instrument",desc:"Group 4 - Comp. Data Cables",ef:6.8},
  {code:"BJD",cat:"Instrument",desc:"Instrument Junction boxes",ef:7.2},{code:"BTD",cat:"Instrument",desc:"Telecom Junction boxes",ef:7.2},
  {code:"BJTD",cat:"Instrument",desc:"Junction boxes",ef:7.2},{code:"Umbilicals",cat:"Instrument",desc:"Topside Umbilicals",ef:6.8},
  {code:"BJE",cat:"Instrument",desc:"Instrument tubes/Tubing",ef:7.2},{code:"BTA",cat:"Instrument",desc:"Telecom. Apparatus",ef:24},
  {code:"BJG",cat:"Instrument",desc:"Accessories",ef:7.2},{code:"BJZ",cat:"Instrument",desc:"Other instrument bulk",ef:7.2},
  {code:"BTZ",cat:"Instrument",desc:"Other telecom bulk",ef:7.2},{code:"BJTZ",cat:"Instrument",desc:"Other instrument/telecom bulk",ef:7.2},
  {code:"BEAA",cat:"Electro",desc:"Group 1 - Electric Cable",ef:6.8},{code:"BEAB",cat:"Electro",desc:"Group 2 - Electric Cable",ef:6.8},
  {code:"BEAC",cat:"Electro",desc:"Group 3 - Electric Cable",ef:6.8},{code:"BEAD",cat:"Electro",desc:"Group 4 - Electric Cable",ef:6.8},
  {code:"BEAE",cat:"Electro",desc:"Group 5 - Electric Cable",ef:6.8},{code:"BEAF",cat:"Electro",desc:"Group 6 - Heating cable",ef:6.8},
  {code:"BEAG",cat:"Electro",desc:"Group 7 - Heating cable",ef:6.8},{code:"BEB",cat:"Electro",desc:"Cable trays, conduit & suspension",ef:7.2},
  {code:"BEC",cat:"Electro",desc:"Lights",ef:18},{code:"BED",cat:"Electro",desc:"Junction boxes",ef:5.6},
  {code:"BEE",cat:"Electro",desc:"Accessories",ef:5.2},{code:"BEZ",cat:"Electro",desc:"Other electrical bulk",ef:5.2},
  {code:"BHB",cat:"HVAC",desc:"Inline items and dampers",ef:7.2},
  {code:"BMA_Struktur",cat:"Surface treatment",desc:"Structures",ef:6.6},{code:"BMA_Vegger",cat:"Surface treatment",desc:"Walls",ef:6.6},
  {code:"BMA_Tak",cat:"Surface treatment",desc:"Roof surfaces",ef:6.6},{code:"BMA_Dekksflater",cat:"Surface treatment",desc:"Deck surfaces",ef:6.6},
  {code:"BMA_Dorer",cat:"Surface treatment",desc:"Doors",ef:6.6},{code:"BMA_Ror_OD_4",cat:"Surface treatment",desc:"Pipes OD<4\"",ef:6.6},
  {code:"BMA_Ror_OD_4_OD_10",cat:"Surface treatment",desc:"Pipes 4\"<OD<10\"",ef:6.6},{code:"BMA_Ror_OD_10",cat:"Surface treatment",desc:"Pipes OD>10\"",ef:6.6},
  {code:"BMA_Utstyr",cat:"Surface treatment",desc:"Equipment",ef:6.6},{code:"BMA_Tanker_utvendig",cat:"Surface treatment",desc:"Outside tanks",ef:6.6},
  {code:"BMA_Tanker_invendig",cat:"Surface treatment",desc:"Inside tanks",ef:6.6},{code:"BMA_Kanaler",cat:"Surface treatment",desc:"Channels",ef:6.6},
  {code:"BMA_Isolerte_flater",cat:"Surface treatment",desc:"Isolated surfaces",ef:6.6},
  {code:"EJ",cat:"Instrument",desc:"Instrument",ef:24},{code:"EE",cat:"Electro",desc:"Electro",ef:34},
  {code:"EG",cat:"HVAC",desc:"HVAC",ef:7.2},{code:"ES",cat:"Safety",desc:"Safety",ef:7.2},
  {code:"EZ",cat:"Mechanical",desc:"In-line equipment",ef:7.2},{code:"EZR",cat:"Mechanical",desc:"Mechanical rotating",ef:7.2},
  {code:"BLA",cat:"Piping",desc:"Pipes, flanges & fittings",ef:3},{code:"BLB",cat:"Piping",desc:"Valves",ef:3},
  {code:"BLC",cat:"Piping",desc:"Supports",ef:3},{code:"BLD",cat:"Piping",desc:"Insulation (INS)",ef:3},
  {code:"BLZ",cat:"Piping",desc:"Other piping bulk",ef:3},{code:"BLD_Klasse_1",cat:"Insulation",desc:"Insulation class 1 - Heat conservation",ef:-1},
  {code:"BNAA",cat:"Structure",desc:"Primary Structures",ef:10},{code:"BNAB",cat:"Structure",desc:"Secondary Structures",ef:10},
  {code:"BNAC",cat:"Structure",desc:"Outfitting: Access platforms",ef:10},{code:"BNAD",cat:"Structure",desc:"Outfitting: Wall & Eq. support",ef:10},
  {code:"BNAE",cat:"Structure",desc:"Outfitting: Walkways",ef:10},{code:"BNAF",cat:"Structure",desc:"Outfitting: Monorails",ef:10},
  {code:"BNAG",cat:"Structure",desc:"Outfitting: Handrails",ef:10},{code:"BNAH",cat:"Structure",desc:"Outfitting: Sleeves",ef:10},
  {code:"BNAJ",cat:"Structure",desc:"Outfitting: Dropped object protection",ef:10},{code:"BNAK",cat:"Structure",desc:"Outfitting: Grating",ef:10},
  {code:"BNAL",cat:"Structure",desc:"Other Outfitting Structures",ef:10},{code:"BNC",cat:"Structure",desc:"Temporary installation aids",ef:10},
  {code:"BND",cat:"Structure",desc:"Grillage/seafastening/load out",ef:10},{code:"BNZ",cat:"Structure",desc:"Other structural bulk",ef:10},
  {code:"CS",cat:"Material",desc:"Carbon Steel",ef:10},{code:"SS",cat:"Material",desc:"Stainless Steel",ef:10},
  {code:"AL",cat:"Material",desc:"Aluminium",ef:10},{code:"GRP",cat:"Material",desc:"Glassfiber reinforced plastics",ef:10},
];
const COR_MAP = {};
COR_LOOKUP.forEach(r => { COR_MAP[r.code] = r; });

// ── Column-mapping schema ─────────────────────────────────────────────────────
// Each field lists aliases in descending priority. The engine tries:
//   1. exact normalised match
//   2. header contains alias OR alias contains header
//   3. shared word count >= 2
// Optional fields (Material) are matched strictly instead — see wordColMatch.
// If confidence is low the user is prompted to try AI mapping.
const FIELD_SCHEMAS = {
  MTO: {
    desc:   { label: "Item Description",    req: true,
              aliases: ["weight item descr","item description","description","item desc",
                        "tag description","component description","item name","descr",
                        "component","name","short description"] },
    mat:    { label: "Material",            req: false,
              aliases: ["material","material type","mat","material code","material grade",
                        "alloy","spec","specification","material spec"] },
    cor:    { label: "COR Code",            req: true,
              aliases: ["cost code cor","cor code","cor","costcode","cost code",
                        "commodity code","discipline code","material group","wbs code",
                        "account code","budget code","class code"] },
    mhc:    { label: "Handling Code",       req: true,
              aliases: ["mod. handl. code","module handling code","modular handling code",
                        "handling code","mhc","mod handling","modular handling",
                        "module code","handl code","mod handl","installation code"] },
    weight: { label: "Gross Dry Weight (kg)", req: true,
              aliases: ["gross dry weight (kg)","gross dry weight","gdw","dry weight (kg)",
                        "dry weight","gross weight (kg)","gross weight","weight (kg)",
                        "weight kg","net weight (kg)","net weight","wt (kg)","wt kg",
                        "weight","mass (kg)","mass","total weight","unit weight"] },
  },
  MEL: {
    desc:   { label: "Equipment Description", req: true,
              aliases: ["equipment type description","equipment type descr",
                        "equipment description","equip type desc","tag description",
                        "equipment name","description","equip desc","tag desc",
                        "name","item description","descr"] },
    cor:    { label: "COR Code",              req: true,
              aliases: ["cost code cor","cor code","cor","costcode","cost code",
                        "commodity code","discipline code","material group","wbs code",
                        "account code","class code"] },
    mhc:    { label: "Handling Code",         req: true,
              aliases: ["mod. handl. code","module handling code","modular handling code",
                        "handling code","mhc","mod handling","modular handling",
                        "module code","handl code","installation code"] },
    weight: { label: "Gross Dry Weight (kg)", req: true,
              aliases: ["gross dry weight (kg)","gross dry weight","gdw","dry weight (kg)",
                        "dry weight","gross weight (kg)","gross weight","weight (kg)",
                        "weight kg","net weight (kg)","net weight","wt (kg)","wt kg",
                        "weight","mass (kg)","mass","total weight"] },
  },
};

function normCol(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function bestColMatch(headers, aliases) {
  const nHeaders = headers.map(h => ({ orig: h, norm: normCol(h) }));
  const nAliases  = aliases.map(normCol);
  // 1. exact
  for (const { orig, norm } of nHeaders) {
    if (nAliases.includes(norm)) return orig;
  }
  // 2. substring
  for (const { orig, norm } of nHeaders) {
    for (const a of nAliases) {
      if (a.length > 2 && (norm.includes(a) || a.includes(norm))) return orig;
    }
  }
  // 3. word overlap >= 2 significant words
  for (const { orig, norm } of nHeaders) {
    const hw = new Set(norm.split(" ").filter(w => w.length > 2));
    for (const a of nAliases) {
      const aw = a.split(" ").filter(w => w.length > 2);
      if (aw.filter(w => hw.has(w)).length >= 2) return orig;
    }
  }
  return null;
}

// For optional fields (Material), where no column beats a wrong one: the alias has
// to be the whole header or whole words of it, tried in the aliases' order. So
// "Material Description" and "Mat. Spec" count, but not "Estimated Weight"
// (m-a-t inside a word), "Inspection" (s-p-e-c) or a bare "Type" (part of
// "material type"). A long alias word may begin a longer one ("Materialkvalitet").
function wordColMatch(headers, aliases) {
  const hs = headers.map(h => ({ orig: h, norm: normCol(h) }));
  const as = aliases.map(normCol);
  for (const a of as) {
    const hit = hs.find(h => h.norm === a);
    if (hit) return hit.orig;
  }
  const fits = (norm, a) => {
    const hw = norm.split(" "), aw = a.split(" ");
    for (let i = 0; i + aw.length <= hw.length; i++) {
      if (aw.every((x, j) => hw[i + j] === x || (x.length >= 5 && hw[i + j].startsWith(x)))) return true;
    }
    return false;
  };
  for (const a of as) {
    const hit = hs.find(h => fits(h.norm, a));
    if (hit) return hit.orig;
  }
  return null;
}

function autoMapHeaders(headers, schemaType) {
  const schema  = FIELD_SCHEMAS[schemaType];
  const mapping = {};
  for (const [key, def] of Object.entries(schema)) {
    mapping[key] = def.req ? bestColMatch(headers, def.aliases) : null;
  }
  // Optional fields go last and only take a column no required field is using.
  const taken = new Set(Object.values(mapping).filter(Boolean));
  for (const [key, def] of Object.entries(schema)) {
    if (!def.req) mapping[key] = wordColMatch(headers.filter(h => !taken.has(h)), def.aliases);
  }
  const reqFields   = Object.entries(schema).filter(([, d]) => d.req);
  const mappedReq   = reqFields.filter(([k]) => mapping[k]).length;
  const confidence  = reqFields.length > 0 ? mappedReq / reqFields.length : 0;
  return { mapping, confidence };
}

// Score a row on how likely it is to be a header row
function scoreHeaderRow(row) {
  const HEADER_KEYWORDS = [
    "description","descr","desc","name","type","item","tag","equip","component",
    "weight","wt","mass","kg","gdw","gross","dry",
    "code","cor","cost","commodity","class","account","wbs","group","discipline",
    "material","mat","alloy","spec",
    "handling","handl","mhc","module","mod","install",
    "qty","quantity","unit","no","number","ref","id",
  ];
  const cells = row.map(v => String(v == null ? "" : v).trim()).filter(Boolean);
  if (cells.length < 2) return 0;
  const textCells    = cells.filter(v => isNaN(Number(v)) || v.length > 8);
  const keywordHits  = cells.filter(v =>
    HEADER_KEYWORDS.some(kw => v.toLowerCase().includes(kw))
  ).length;
  return textCells.length * 1.5 + keywordHits * 4 + cells.length * 0.3;
}

function detectHeaderRow(rawRows) {
  // Scan first 25 rows, return index of most likely header row
  const scan = rawRows.slice(0, 25);
  let bestIdx = 0, bestScore = -1;
  scan.forEach((row, i) => {
    const score = scoreHeaderRow(row);
    if (score > bestScore) { bestScore = score; bestIdx = i; }
  });
  return bestIdx;
}

function parseSheetFromRow(rawRows, headerRowIdx) {
  // Given all rows and a chosen header row index, return { headers, sampleRows }
  const headerArr = (rawRows[headerRowIdx] || []).map(h => String(h == null ? "" : h).trim());
  // Deduplicate blank/repeated headers by appending index
  const headers = headerArr.map((h, i) => {
    if (!h) return "_col" + i;
    let name = h, count = 0;
    const base = h;
    while (headerArr.slice(0, i).includes(name)) { count++; name = base + "_" + count; }
    return name;
  }).filter(h => h !== "_col" + headerArr.indexOf(""));  // keep only non-empty originals

  // Re-derive headers preserving positions for all columns
  const finalHeaders = headerArr.map((h, i) => h || ("_col" + i));

  const sampleRows = rawRows.slice(headerRowIdx + 1, headerRowIdx + 9)
    .filter(row => row.some(v => v !== "" && v !== null && v !== undefined))
    .map(rowArr => {
      const obj = {};
      finalHeaders.forEach((h, i) => { obj[h] = rowArr[i]; });
      return obj;
    });
  return { headers: finalHeaders, sampleRows };
}

function detectSheets(wb) {
  const result = [];
  for (const name of wb.SheetNames) {
    const ws  = wb.Sheets[name];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (raw.length < 2) continue;

    const headerRowIdx = detectHeaderRow(raw);
    const { headers, sampleRows } = parseSheetFromRow(raw, headerRowIdx);
    const visibleHeaders = headers.filter(h => !h.startsWith("_col"));
    if (visibleHeaders.length < 2) continue;

    const mto = autoMapHeaders(visibleHeaders, "MTO");
    const mel = autoMapHeaders(visibleHeaders, "MEL");
    let type = "unknown", mapping = {}, confidence = 0;
    if (mto.confidence >= mel.confidence && mto.confidence > 0.4) {
      type = "MTO"; mapping = mto.mapping; confidence = mto.confidence;
    } else if (mel.confidence > 0.4) {
      type = "MEL"; mapping = mel.mapping; confidence = mel.confidence;
    } else if (mto.confidence > 0) {
      type = "MTO"; mapping = mto.mapping; confidence = mto.confidence;
    } else {
      type = "MTO"; mapping = mto.mapping; confidence = 0;  // show sheet anyway
    }

    // Store raw preview rows (first 20) so UI can let user pick header row
    const rawPreview = raw.slice(0, 20).map(row =>
      row.map(v => v === null || v === undefined ? "" : String(v))
    );

    result.push({ name, headers: visibleHeaders, sampleRows,
                  headerRowIdx, rawPreview,
                  type, mapping, confidence,
                  totalRows: Math.max(0, raw.length - 1 - headerRowIdx),
                  include: false });
  }
  return result;
}



// ── Calculation (works with any column mapping) ───────────────────────────────
function calcSheets(wb, sheetMetas) {
  const mtoRows = [], melRows = [];
  for (const sm of sheetMetas) {
    if (!sm.include || sm.type === "unknown") continue;
    const ws  = wb.Sheets[sm.name];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (raw.length < 2) continue;
    const hIdx = sm.headerRowIdx != null ? sm.headerRowIdx : detectHeaderRow(raw);
    const { headers } = parseSheetFromRow(raw, hIdx);
    // raw[0] is the first row of the sheet's used range, so a row's number in the
    // workbook is that row + the header's offset + its place below the header.
    const firstRow = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
    raw.slice(hIdx + 1).forEach((rowArr, idx) => {
      const row = {};
      headers.forEach((h, j) => { row[h] = rowArr[j]; });
      const m = sm.mapping;
      const desc      = m.desc   ? String(row[m.desc]   || "") : "";
      const material  = m.mat    ? String(row[m.mat]    || "") : "";
      const cor       = m.cor    ? String(row[m.cor]    || "").trim() : "";
      const mhc       = m.mhc   ? String(row[m.mhc]    || "").trim() : "";
      const weightRaw = m.weight ? row[m.weight] : "";
      if (!desc || !desc.trim()) return; // skip rows with blank description
      // skip summary/total rows (bottom lines)
      const descL = desc.trim().toLowerCase();
      const SKIP_LABELS = ['total','subtotal','sub-total','grand total','bottom line','sum total','totalt','netto','brutto','net weight','gross weight total','sum'];
      if (SKIP_LABELS.some(p => descL === p || descL === p + ':' || descL === p + ' :') || descL.startsWith('bottom line') || (descL.startsWith('total ') && !descL.includes('valve') && !descL.includes('assembly'))) return;
      // Only calculate NP and RP handling codes — skip all others silently
      if (mhc !== "NP" && mhc !== "RP") return;
      const entry = { _sheet: sm.name, _row: firstRow + hIdx + 1 + idx, _type: sm.type,
                      desc, material, cor, mhc, weightRaw };
      if (sm.type === "MTO") mtoRows.push(entry);
      else melRows.push(entry);
    });
  }

  function validateRows(rows) {
    const out = [], errs = [];
    for (const r of rows) {
      const rowErrs = [];
      if (!r.cor) {
        rowErrs.push({ col: "COR Code", val: r.cor, msg: "COR code is blank.", notFound: false });
      } else if (!COR_MAP[r.cor]) {
        rowErrs.push({ col: "COR Code", val: r.cor, msg: "COR code '" + r.cor + "' not in lookup.", notFound: true });
      }
      const w = Number(r.weightRaw);
      if (r.weightRaw === "" || r.weightRaw === null || r.weightRaw === undefined) {
        rowErrs.push({ col: "Weight", val: r.weightRaw, msg: "Weight is blank." });
      } else if (isNaN(w)) {
        rowErrs.push({ col: "Weight", val: r.weightRaw, msg: "Weight '" + r.weightRaw + "' is not numeric." });
      } else if (w < 0 && r.mhc !== "RP") {
        rowErrs.push({ col: "Weight", val: r.weightRaw, msg: "Weight '" + r.weightRaw + "' is negative on an NP row." });
      }
      // Removal (RP) weights are often entered as negative: count them as positive,
      // and mark the row so the results can show which ones were converted.
      const weightFlipped = w < 0 && r.mhc === "RP";
      const weight = weightFlipped ? -w : w;
      const corEntry = COR_MAP[r.cor];
      let emissionTco2e = null, emissionFactor = null, category = null, corDesc = null;
      if (!rowErrs.length && corEntry) {
        emissionFactor = corEntry.ef; category = corEntry.cat; corDesc = corEntry.desc;
        emissionTco2e = (weight * emissionFactor) / 1000;
      }
      const row = { source: r._type, sheet: r._sheet, rowNum: r._row,
                    desc: r.desc, material: r.material, cor: r.cor, mhc: r.mhc,
                    weight: rowErrs.find(e => e.col === "Weight") ? null : weight, weightFlipped,
                    category, corDesc, emissionFactor, emissionTco2e,
                    status: rowErrs.length ? "ERROR" : "VALID", errors: rowErrs };
      if (rowErrs.length) errs.push({ sheet: r._sheet, row: r._row, desc: r.desc, cor: r.cor, errs: rowErrs });
      out.push(row);
    }
    return { rows: out, errs };
  }

  const mto = validateRows(mtoRows);
  const mel = validateRows(melRows);
  const allRows   = [...mto.rows, ...mel.rows];
  const allErrors = [...mto.errs, ...mel.errs];
  const mtoTotal  = mto.rows.filter(r => r.status === "VALID").reduce((s, r) => s + (r.emissionTco2e || 0), 0);
  const melTotal  = mel.rows.filter(r => r.status === "VALID").reduce((s, r) => s + (r.emissionTco2e || 0), 0);
  const unknownCors = [...new Set(allErrors.flatMap(e => e.errs.filter(x => x.notFound).map(x => x.val)))].filter(Boolean);
  return {
    success: true,
    status: allErrors.length > 0 ? "completed_with_errors" : "success",
    mtoTotal, melTotal, combined: mtoTotal + melTotal,
    mtoRows: mto.rows, melRows: mel.rows, allRows,
    errors: allErrors, unknownCors,
    flippedWeights: allRows.filter(r => r.weightFlipped).length,
    sheets: sheetMetas.filter(s => s.include),
  };
}

// ── Local COR suggestion (no API — pure keyword scoring) ──────────────────────
function localSuggestCOR(descTexts, n = 3) {
  const text  = descTexts.filter(Boolean).join(" ").toLowerCase();
  const words = text.split(/[^a-z0-9]+/).filter(w => w.length > 2);
  // Domain keyword → likely COR codes (high-confidence boosts)
  const DOMAIN = [
    { kws:["valve","valv","kontrollventil"],             codes:["BJB","BLB","BHB"] },
    { kws:["pipe","piping","flange","fitting","rør"],    codes:["BLA"] },
    { kws:["cable","kabel","wiring"],                    codes:["BJCA","BEAA","BEAB"] },
    { kws:["struct","struktur","beam","column","stål"],  codes:["BNAA","BNAB"] },
    { kws:["platform","walkway","grating","handrail"],   codes:["BNAC","BNAE","BNAK","BNAG"] },
    { kws:["pump","kompressor","compressor","motor","turbo","compr"],codes:["EZR"] },
    { kws:["vessel","tank","exchanger","separator"],     codes:["EZ"] },
    { kws:["instrument","transmitter","sensor","gauge"], codes:["BJA"] },
    { kws:["junction","jbox","junction box"],            codes:["BJD","BED"] },
    { kws:["insulation","isolasjon"],                    codes:["BLD","BCG"] },
    { kws:["electric","elektro","light","lighting"],     codes:["BEAA","BEC"] },
    { kws:["cable tray","tray","conduit"],               codes:["BEB"] },
    { kws:["hvac","duct","damper","ventil"],             codes:["EG","BHB"] },
    { kws:["paint","coating","surface","maling"],        codes:["BMA_Struktur"] },
    { kws:["support","hanger","bracket"],                codes:["BLC"] },
    { kws:["steel","stainless","carbon"],                codes:["CS","SS"] },
    { kws:["telecom","tele","coax","optical","fibre"],   codes:["BTA","BTCA","BTCC"] },
    { kws:["safety","sikkerhet","fire","brann"],         codes:["ES"] },
    { kws:["scaffold","temporary","stillas"],            codes:["BNC"] },
  ];

  const scores = COR_LOOKUP.map(c => {
    const corText  = (c.code + " " + c.cat + " " + c.desc).toLowerCase();
    const corWords = corText.split(/[^a-z0-9]+/).filter(w => w.length > 2);
    let score = 0;
    // Word overlap
    words.forEach(w => {
      if (corWords.includes(w)) score += 4;
      else corWords.forEach(cw => {
        if (w.length > 3 && cw.length > 3 && (w.includes(cw) || cw.includes(w))) score += 1;
      });
    });
    // Domain keyword bonus
    DOMAIN.forEach(({ kws, codes }) => {
      if (codes.includes(c.code) && kws.some(kw => text.includes(kw))) score += 12;
    });
    return { code: c.code, category: c.cat, description: c.desc, ef: c.ef, score,
             reason: score > 0 ? "Keyword match against description and COR library" : "No strong match" };
  });

  return scores.sort((a, b) => b.score - a.score).slice(0, n);
}

// ── Suggested replacements for a COR code that isn't in the lookup ────────────
// The code itself is the strongest clue: the same code written another way
// ("bnab", "BMA Struktur"), a known code with something added ("BLB-01", "EZR2"),
// the start of a family ("BNA"), or one slip away ("BAL"). The row descriptions
// rank the codes within those, and are all there is to go on when the code says
// nothing. A code that matches on neither is not offered.
const corKey = s => String(s == null ? "" : s).toUpperCase()
  .replace(/Ø/g, "O").replace(/Å/g, "A").replace(/Æ/g, "AE").replace(/[^A-Z0-9]/g, "");
// a and b differ by one inserted, deleted or changed character, or two swapped neighbours
function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1)
      || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
function suggestCOR(code, descTexts) {
  const key = corKey(code);
  // "BLB-01", "BLB 2", "EZR2": the known code, then a separator or a digit — not "ALARM" for AL
  let head = "";
  const heads = String(code == null ? "" : code).toUpperCase().split(/[^A-Z0-9ØÅÆ]+/).map(corKey).filter(Boolean)
    .map(p => (head += p));
  const startsWithCode = ck => key.length > ck.length && key.startsWith(ck)
    && (/\d/.test(key[ck.length]) || heads.includes(ck));
  const byDesc = {};
  localSuggestCOR(descTexts, COR_LOOKUP.length).forEach(s => { byDesc[s.code] = s.score; });
  return COR_LOOKUP.map(c => {
    const ck = corKey(c.code);
    const byCode = !key ? 0
      : ck === key ? 1000
      : startsWithCode(ck) ? 500 + ck.length
      : key.length >= 2 && ck.startsWith(key) ? 300
      : key.length >= 3 && ck.length >= 3 && oneEditApart(key, ck) ? 200
      : 0;
    return { code: c.code, category: c.cat, description: c.desc, ef: c.ef, score: byCode + (byDesc[c.code] || 0) };
  }).filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
}

// ── applyOverrides — pure function, applies user COR overrides to a result ────
function applyOverrides(calcResult, overrides) {
  if (!calcResult || !calcResult.allRows || !overrides || Object.keys(overrides).length === 0) return calcResult;
  const newAllRows = calcResult.allRows.map(row => {
    const key = row.sheet + "|" + row.rowNum;
    const oc  = overrides[key];
    if (!oc) return row;
    const entry = COR_MAP[oc];
    if (!entry || row.weight == null || isNaN(Number(row.weight))) return row;
    const ef  = entry.ef;
    const tco = (Number(row.weight) * ef) / 1000;
    return { ...row, cor: oc, category: entry.cat, corDesc: entry.desc,
             emissionFactor: ef, emissionTco2e: tco, status: "VALID", errors: [], _overridden: true,
             _originalCor: row._originalCor || row.cor };
  });
  const mtoRows = newAllRows.filter(r => r.source === "MTO");
  const melRows = newAllRows.filter(r => r.source === "MEL");
  const mtoTotal = mtoRows.filter(r => r.status === "VALID").reduce((s, r) => s + (r.emissionTco2e || 0), 0);
  const melTotal = melRows.filter(r => r.status === "VALID").reduce((s, r) => s + (r.emissionTco2e || 0), 0);
  const errs = newAllRows.filter(r => r.status === "ERROR").map(r => ({
    sheet: r.sheet, row: r.rowNum, desc: r.desc, cor: r.cor, errs: r.errors
  }));
  const unknownCors = [...new Set(errs.flatMap(e => (e.errs||[]).filter(x => x.notFound).map(x => x.val)))].filter(Boolean);
  return { ...calcResult, allRows: newAllRows, mtoRows, melRows, mtoTotal, melTotal,
           combined: mtoTotal + melTotal, errors: errs, unknownCors,
           status: errs.length > 0 ? "completed_with_errors" : "success" };
}

// ── FootprintTab ──────────────────────────────────────────────────────────────
// ── Strip large row arrays before persisting footprint to project ──────────────
// allRows/mtoRows/melRows can be 100k+ items; keep them in session memory only.
// The summary, overrides, and meta are enough to show dashboard & mapping UI.
// Drop the large per-row arrays AND the (potentially huge) per-row error list before
// persisting. Only compact, summary-level fields are stored; full detail stays in the
// in-session result and is available via the Download Excel button.
const stripForSave = r => !r ? null : (({ allRows:_, mtoRows:__, melRows:___, errors:____, ...rest }) => rest)(r);

// ── Environmental Budget — itemised, ADDITIVE dashboard entries ───────────────
// The Environmental Budget tab computes MTO / MEL footprints from an uploaded
// workbook. "Add to dashboard" APPENDS those results here as entries — it never
// replaces what is already on the dashboard, every entry names its source
// (MTO / MEL / Manual), and every line stays editable in place. Edits are
// written to the project changelog.
//   project.footprintEntries = [{ id, source, label, file, addedAt, note?, legacy?,
//                                 lines: [{ id, category, mhc, tco2e, rows?, note? }] }]
// project.footprintSummary is DERIVED from the entries (fpSummaryFromEntries) and
// re-written on every change, so the portfolio overview and the PDF report —
// which read it — stay in step without knowing about entries.
const FP_SOURCES    = ["MTO", "MEL", "Manual"];
const FP_CATEGORIES = [...new Set(COR_LOOKUP.map(c => c.cat))];
let fpSeq = 0;
const fpUid = () => "fp_" + Date.now().toString(36) + (++fpSeq).toString(36) + Math.random().toString(36).slice(2, 5);
const fpN   = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const fpFmt = v => fpN(v).toFixed(3);
// What a stored value really is: up to 6 decimals, trailing zeros trimmed but never
// fewer than 3 — so a hand-edited 0.0004 doesn't read "0.000" and audit-log
// before/after values never look identical.
const fpDisp = v => fpN(v).toFixed(6).replace(/(\.\d{3}\d*?)0+$/, "$1");
const fpTone = src => src === "MTO" ? { c:T.teal, bg:T.tealBg, bd:T.tealBd }
                    : src === "MEL" ? { c:T.blue, bg:T.blueBg, bd:T.blueBd }
                    :                 { c:T.purple, bg:T.purpleBg, bd:T.purpleBd };
const FP_NPRP_HINT = "NP — New Permanently · RP — Removal of Permanent items";

// Strict number parsing for budget cells. Accepts "12.5", "12,5", "1 234,5",
// "1,234.5", "1.234,5", "-3"; returns null for anything else (never a truncated
// "1" from "1 234,5"). A lone comma is a decimal mark (nb-NO), several are thousands.
function fpParseNumber(s) {
  let t = String(s == null ? "" : s).replace(/[\s  ]/g, "").replace(/−/g, "-");
  if (t === "") return 0;
  const lastC = t.lastIndexOf(","), lastD = t.lastIndexOf(".");
  if (lastC >= 0 && lastD >= 0) {
    t = lastC > lastD ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (lastC >= 0) {
    t = (t.match(/,/g).length === 1) ? t.replace(",", ".") : t.replace(/,/g, "");
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

// Group VALID calculation rows into editable lines: one per COR category × NP/RP.
// (Ids are added when the lines are actually saved, not while rendering.)
function fpLinesFromRows(rows) {
  const m = new Map();
  rows.forEach(r => {
    const category = r.category || "Uncategorised";
    const mhc = r.mhc === "RP" ? "RP" : r.mhc === "NP" ? "NP" : "";
    const k = category + "|" + mhc;
    const cur = m.get(k) || { category, mhc, tco2e: 0, rows: 0 };
    cur.tco2e += fpN(r.emissionTco2e); cur.rows += 1;
    m.set(k, cur);
  });
  return [...m.values()].sort((a, b) => b.tco2e - a.tco2e)
    .map(l => ({ category: l.category, mhc: l.mhc, tco2e: Number(l.tco2e.toFixed(6)), rows: l.rows, note: "" }));
}

// Make any footprintEntries value safe to render and edit: every entry and line
// gets a unique, STABLE id (index-based when missing, so armed-confirm keys and
// patches never hit more than one row), source/mhc/numbers/strings are coerced.
function fpNormEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const uniq = (id, fallback) => {
    let k = (typeof id === "string" || typeof id === "number") && String(id) ? String(id) : fallback;
    while (seen.has(k)) k += "_";
    seen.add(k);
    return k;
  };
  const isObj = x => x && typeof x === "object" && !Array.isArray(x);
  return raw.filter(isObj).map((e, ei) => {
    const up = String(e.source || "").toUpperCase();
    const source = up === "MTO" || up === "MEL" ? up : "Manual";
    const eid = uniq(e.id, "fp_e" + ei);
    const lines = (Array.isArray(e.lines) ? e.lines : []).filter(isObj).map((l, li) => ({
      ...l,
      id: uniq(l.id, eid + "_l" + li),
      category: String(l.category == null ? "" : l.category),
      mhc: l.mhc === "NP" || l.mhc === "RP" ? l.mhc : "",
      tco2e: fpN(l.tco2e),
      rows: l.rows == null || l.rows === "" ? undefined : fpN(l.rows),
      note: String(l.note == null ? "" : l.note),
    }));
    return { ...e, id: eid, source, lines,
      label: String(e.label == null ? "" : e.label), file: String(e.file == null ? "" : e.file),
      addedAt: typeof e.addedAt === "string" ? e.addedAt : "", note: e.note == null ? "" : String(e.note) };
  });
}

// Projects saved before entries existed carry one merged footprintSummary (and the
// old calculation wrote it after every run). Show it as editable entries — one per
// source — instead of losing it. `legacy:true` lets "Add to dashboard" warn that
// re-adding the same workbook would count it twice.
function fpLegacyEntries(s) {
  if (!s || typeof s !== "object") return [];
  const mto = fpN(s.mtoTotal), mel = fpN(s.melTotal), comb = fpN(s.combined);
  const np = fpN(s.npTotal), rp = fpN(s.rpTotal);
  const mk = (source, v) => {
    const key = "fp_legacy_" + source.toLowerCase();
    // The old summary stored NP/RP only as one combined split: apportion it by this
    // source's share so NP + RP still reconcile to the total (said so in the note).
    const split = comb !== 0 && (np !== 0 || rp !== 0);
    const lines = split
      ? [{ mhc: "NP", t: np }, { mhc: "RP", t: rp }].filter(x => x.t !== 0)
          .map(x => ({ id: key + "_" + x.mhc.toLowerCase(), category: "All categories", mhc: x.mhc,
                       tco2e: Number((x.t * v / comb).toFixed(6)), note: "" }))
      : [{ id: key + "_l", category: "All categories", mhc: "", tco2e: fpN(v), note: "" }];
    const resid = v - lines.reduce((a, l) => a + l.tco2e, 0);
    if (Math.abs(resid) > 5e-7) lines.push({ id: key + "_r", category: "All categories", mhc: "", tco2e: Number(resid.toFixed(6)), note: "" });
    return { id: key, legacy: true, source, label: "Earlier summary", file: "", addedAt: s.date || "",
      note: "Carried over from the earlier single-summary format. The NP/RP split per source is apportioned from the combined split and the category breakdown was not kept — re-add from the Environmental Budget tab for the full detail.",
      lines };
  };
  const out = [];
  if (mto) out.push(mk("MTO", mto));
  if (mel) out.push(mk("MEL", mel));
  if (!out.length && comb) out.push(mk("Manual", comb));
  return out;
}
function fpEntriesOf(project) {
  const raw = project && project.footprintEntries;
  if (Array.isArray(raw) && raw.length) return fpNormEntries(raw);
  return fpLegacyEntries(project && project.footprintSummary);
}

// The persisted summary shape the portfolio overview / PDF already read, plus a
// per-source split (total / NP / RP) the dashboard shows for each of MTO and MEL.
function fpSummaryFromEntries(entries) {
  const lines = entries.flatMap(e => (e.lines || []).map(l => ({ ...l, source: e.source })));
  const sum = arr => arr.reduce((s, l) => s + fpN(l.tco2e), 0);
  const bucket = src => {
    const ls = lines.filter(l => src === "Manual" ? (l.source !== "MTO" && l.source !== "MEL") : l.source === src);
    return { total: sum(ls), np: sum(ls.filter(l => l.mhc === "NP")), rp: sum(ls.filter(l => l.mhc === "RP")) };
  };
  const byCat = {};
  lines.forEach(l => { const k = String(l.category == null ? "" : l.category).trim() || "Uncategorised"; byCat[k] = (byCat[k] || 0) + fpN(l.tco2e); });
  const sources = { MTO: bucket("MTO"), MEL: bucket("MEL"), Manual: bucket("Manual") };
  return {
    scope:       "Scope 3 Cat 1",
    combined:    sum(lines),
    mtoTotal:    sources.MTO.total,
    melTotal:    sources.MEL.total,
    manualTotal: sources.Manual.total,
    npTotal:     sum(lines.filter(l => l.mhc === "NP")),
    rpTotal:     sum(lines.filter(l => l.mhc === "RP")),
    sources,
    catBreakdown: Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
      .map(([cat, tco2e]) => ({ cat, tco2e })),
    date: entries.reduce((m, e) => (e.addedAt && e.addedAt > m ? e.addedAt : m), "") || new Date().toISOString(),
  };
}

// Commit-on-blur input for budget cells: typing is a local draft, so the project
// (and the changelog) records one clean edit — not one per keystroke. Enter
// commits, Escape reverts. A number that can't be parsed is NOT discarded: the
// draft stays, the cell turns red and says why.
function BudgetInput({ value, onCommit, num, align, mono, placeholder, ariaLabel, list }) {
  const [draft, setDraft] = useState(null);
  const [bad, setBad]     = useState(false);
  const [f, setF]         = useState(false);
  const cancelled = React.useRef(false);
  const raw   = value == null ? "" : String(value);
  const shown = draft !== null ? draft : (num && raw !== "" ? (f ? raw : fpDisp(value)) : raw);
  const commit = () => {
    if (cancelled.current) { cancelled.current = false; setDraft(null); setBad(false); return; }
    if (draft === null) return;
    let v = draft.trim();
    if (num) {
      const n = fpParseNumber(v);
      if (n === null) { setBad(true); return; }
      v = n;
    }
    setDraft(null); setBad(false);
    if (String(v) !== raw) onCommit(v);
  };
  return (
    <input value={shown} placeholder={placeholder} aria-label={ariaLabel} list={list}
      inputMode={num ? "decimal" : undefined}
      aria-invalid={bad || undefined}
      title={bad ? "Not a number — try 12.5 or 1 234,5" : undefined}
      onFocus={() => { cancelled.current = false; setF(true); }}
      onBlur={() => { setF(false); commit(); }}
      onChange={e => { const v = e.target.value; setDraft(v); if (bad) setBad(false); }}
      onKeyDown={e => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") { cancelled.current = true; e.currentTarget.blur(); }
      }}
      style={{ width:"100%", boxSizing:"border-box", fontFamily: mono ? T.mono : T.sans, fontSize:12,
        color:T.text, textAlign: align || "left", background: f ? T.surface : "transparent",
        border:"1px solid " + (bad ? T.red : f ? T.teal : T.rowBd), borderRadius:4, padding:"5px 6px", outline:"none",
        fontVariantNumeric: mono ? "tabular-nums" : undefined }}/>
  );
}

// Dashboard card — the project's itemised Environmental Budget. Every line is an
// editable row; totals, the source split (MTO / MEL / Manual) with each source's
// NP and RP totals, the category bars and each entry's own NP/RP are all derived
// live from the entries.
function EnvBudgetCard({ project, onChange, setTab, notify }) {
  const entries = fpEntriesOf(project);
  const [collapsed, setCollapsed] = useState({});
  const [armed, arm] = useArmedConfirm();   // "line:<id>" | "entry:<id>" | "clear"

  const sm      = fpSummaryFromEntries(entries);
  const total   = sm.combined;
  const fmtDate = iso => iso ? new Date(iso).toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" }) : "";
  const fmtWhen = iso => iso ? new Date(iso).toLocaleString("en-GB", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }) : "";
  const lastAt  = entries.reduce((m, e) => (e.addedAt && e.addedAt > m ? e.addedAt : m), "");
  const lastId  = (entries.find(e => e.addedAt && e.addedAt === lastAt) || {}).id;
  const totalLines = entries.reduce((s, e) => s + e.lines.length, 0);
  // Long budgets start collapsed (newest entry open) so the dashboard isn't pushed
  // screens down; short ones start open. The user's own toggles win.
  const isCol   = id => id in collapsed ? collapsed[id] : (totalLines > 12 && id !== lastId);
  const pct     = v => total !== 0 ? (v / total) * 100 : 0;             // signed: COR "Insulation" is negative
  const barW    = (v, of) => of > 0 ? Math.max(0, Math.min(100, (v / of) * 100)) : 0;
  const nz      = v => Math.abs(v) > 5e-7;
  const entryTotal = e => e.lines.reduce((s, l) => s + fpN(l.tco2e), 0);
  const entrySplit = e => ({ np: e.lines.filter(l => l.mhc === "NP").reduce((s, l) => s + fpN(l.tco2e), 0),
                             rp: e.lines.filter(l => l.mhc === "RP").reduce((s, l) => s + fpN(l.tco2e), 0) });

  // One place that persists a change: entries + derived summary + changelog entries.
  const commit = (next, logs) => {
    const ts = new Date().toISOString();
    const upd = { ...project, footprintEntries: next,
      changelog: [...(project.changelog || []), ...logs.map(l => ({ id: fpUid(), ts, action: l.action, detail: l.detail, fields: l.fields || [] }))] };
    if (next.length) upd.footprintSummary = fpSummaryFromEntries(next); else delete upd.footprintSummary;
    onChange(upd);
  };
  const tag        = e => e.source + " · " + (e.label || "Untitled");
  const lineTxt    = l => (l.category || "—") + " · " + (l.mhc || "—") + " · " + fpDisp(l.tco2e);
  const linesTxt   = e => e.lines.slice(0, 10).map(lineTxt).join("; ") + (e.lines.length > 10 ? "; +" + (e.lines.length - 10) + " more" : "");
  const patchEntry = (id, patch) => entries.map(e => e.id === id ? { ...e, ...patch } : e);
  const patchLine  = (eid, lid, patch) => entries.map(e => e.id !== eid ? e
    : { ...e, lines: e.lines.map(l => l.id === lid ? { ...l, ...patch } : l) });

  const editLine = (e, l, field, label, val, show) => {
    const s = show || (x => x || "—");
    commit(patchLine(e.id, l.id, { [field]: val }), [{ action: "Edited budget line",
      detail: tag(e) + " — " + (l.category || "(no category)"),
      fields: [{ k: label, from: String(s(l[field])), to: String(s(val)) }] }]);
  };
  const editEntry = (e, field, label, val) => {
    commit(patchEntry(e.id, { [field]: val }), [{ action: "Edited budget entry", detail: tag(e),
      fields: [{ k: label, from: e[field] || "—", to: val || "—" }] }]);
  };
  const addLine = e => {
    const nl = { id: fpUid(), category: "", mhc: "", tco2e: 0, note: "" };
    commit(entries.map(x => x.id === e.id ? { ...x, lines: [...x.lines, nl] } : x),
      [{ action: "Added budget line", detail: tag(e), fields: [{ k: "Line", v: "New empty line" }] }]);
    setCollapsed(c => ({ ...c, [e.id]: false }));
  };
  const delLine = (e, l) => {
    commit(entries.map(x => x.id === e.id ? { ...x, lines: x.lines.filter(y => y.id !== l.id) } : x),
      [{ action: "Deleted budget line", detail: tag(e) + " — " + (l.category || "(no category)"),
         fields: [{ k: "NP/RP", v: l.mhc || "—" }, { k: "tCO₂e", v: fpDisp(l.tco2e) }, ...(l.note ? [{ k: "Note", v: l.note }] : [])] }]);
    if (notify) notify("Budget line deleted");
  };
  const delLog = e => ({ action: "Deleted budget entry", detail: tag(e),
    fields: [{ k: "Lines", v: e.lines.length ? linesTxt(e) : "none" }, { k: "tCO₂e", v: fpDisp(entryTotal(e)) },
             ...(e.file ? [{ k: "File", v: e.file }] : [])] });
  const delEntry = e => {
    commit(entries.filter(x => x.id !== e.id), [delLog(e)]);
    if (notify) notify(e.source + " entry removed from the dashboard");
  };
  const addManual = () => {
    const ne = { id: fpUid(), source: "Manual", label: "Manual entry", file: "", addedAt: new Date().toISOString(),
      lines: [{ id: fpUid(), category: "", mhc: "", tco2e: 0, note: "" }] };
    commit([...entries, ne], [{ action: "Added budget entry", detail: tag(ne), fields: [{ k: "Source", v: "Manual" }] }]);
    setCollapsed(c => ({ ...c, [ne.id]: false }));
  };
  const clearAll = () => {
    commit([], entries.map(delLog));
    if (notify) notify("Environmental budget cleared");
  };

  const ghost = { fontSize:11, padding:"4px 10px", borderRadius:5, border:"1px solid "+T.border, background:"transparent",
                  color:T.muted, cursor:"pointer", fontFamily:T.sans, whiteSpace:"nowrap" };
  const title = <span style={{ fontFamily:T.mono, fontSize:10, fontWeight:700, color:T.text, textTransform:"uppercase", letterSpacing:"0.08em" }}>Environmental Budget</span>;

  if (!entries.length) return (
    <div style={{ marginBottom:"1rem", padding:"10px 14px", borderRadius:9, border:"1px dashed "+T.border, background:T.surface,
      display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
      {title}
      <span style={{ fontSize:11, color:T.muted }}>Nothing on the dashboard yet — add MTO / MEL results from the budget tab, or enter a line by hand.</span>
      <span style={{ marginLeft:"auto", display:"flex", gap:6 }}>
        <button className="hit" onClick={() => setTab("footprint")} style={{ ...ghost, border:"1px solid "+T.tealBd, color:T.teal, fontWeight:500 }}>Open budget →</button>
        <button className="hit" onClick={addManual} style={ghost}>+ Add manual entry</button>
      </span>
    </div>
  );

  const GRID = "minmax(130px,1.5fr) 84px 52px 104px minmax(110px,1.5fr) 56px";
  const th   = { fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:T.muted,
                 textTransform:"uppercase", letterSpacing:"0.06em", padding:"0 6px" };
  const badge = (src) => { const t = fpTone(src); return (
    <span style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:700, padding:"2px 7px", borderRadius:3,
      background:t.bg, color:t.c, border:"1px solid "+t.bd, letterSpacing:"0.05em" }}>{src}</span>); };
  const mhcChip = (m) => m === "NP"
    ? <span title="NP — New Permanently" style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, padding:"2px 7px", borderRadius:3, background:T.tealBg, color:T.teal, border:"1px solid "+T.tealBd }}>NP</span>
    : m === "RP"
    ? <span title="RP — Removal of Permanent items" style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, padding:"2px 7px", borderRadius:3, background:T.blueBg, color:T.blue, border:"1px solid "+T.blueBd }}>RP</span>
    : <span style={{ color:T.muted }}>—</span>;
  const showManual = sm.sources.Manual.total !== 0 || entries.some(e => e.source === "Manual");

  return (
    <div style={{ marginBottom:"1rem", borderRadius:9, overflow:"hidden", border:"1px solid "+T.border, background:T.surface }}>
      <datalist id="fp-cat-list">{FP_CATEGORIES.map(c => <option key={c} value={c}/>)}</datalist>

      {/* Header */}
      <div style={{ padding:"9px 14px", background:T.surface2, borderBottom:"1px solid "+T.border,
        display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
        {title}
        <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted }}>
          Scope 3 Cat 1 · {entries.length} entr{entries.length !== 1 ? "ies" : "y"}{lastAt ? " · last added " + fmtDate(lastAt) : ""}
        </span>
        <span style={{ fontSize:TYPE.data, color:T.muted }}>Click any value to edit — every change is logged in Changes.</span>
        <span style={{ marginLeft:"auto", display:"flex", gap:6, alignItems:"center", flexWrap:"wrap" }}>
          {entries.length > 1 && (entries.every(e => isCol(e.id))
            ? <button className="hit" onClick={() => setCollapsed(Object.fromEntries(entries.map(e => [e.id, false])))} style={ghost}>Expand all</button>
            : <button className="hit" onClick={() => setCollapsed(Object.fromEntries(entries.map(e => [e.id, true])))} style={ghost}>Collapse all</button>)}
          <button className="hit" onClick={addManual} style={ghost}>+ Add manual entry</button>
          <button className="hit" onClick={() => setTab("footprint")}
            style={{ ...ghost, border:"1px solid "+T.tealBd, color:T.teal, fontWeight:500 }}>Open budget →</button>
          {armed === "clear"
            ? <button className="hit" onClick={() => { arm(null); clearAll(); }}
                style={{ ...ghost, border:"1px solid "+T.redBd, color:T.red, fontWeight:600 }}>Sure? Click again to clear</button>
            : <button className="hit" onClick={() => arm("clear")} aria-label="Clear all budget entries" style={ghost}>Clear</button>}
        </span>
      </div>

      {/* Totals — overall, then MTO / MEL / Manual each with its own NP and RP */}
      <div style={{ padding:"12px 14px", display:"flex", gap:16, flexWrap:"wrap", alignItems:"stretch" }}>
        <div style={{ display:"flex", flexDirection:"column", gap:2, paddingRight:16, borderRight:"1px solid "+T.rowBd }}>
          <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.teal, textTransform:"uppercase", letterSpacing:"0.07em" }}>Total</span>
          <span style={{ fontFamily:T.mono, fontSize:18, fontWeight:700, color:T.teal }}>{fpFmt(total)} tCO₂e</span>
          {(nz(sm.npTotal) || nz(sm.rpTotal)) && <div style={{ display:"flex", height:5, borderRadius:3, overflow:"hidden", background:T.border, width:140, marginTop:2 }}>
            <div style={{ width:barW(sm.npTotal, total)+"%", background:T.teal }}/><div style={{ width:barW(sm.rpTotal, total)+"%", background:T.blue }}/>
          </div>}
          {(nz(sm.npTotal) || nz(sm.rpTotal)) && <div style={{ display:"flex", gap:8 }}>
            <span title="NP — New Permanently" style={{ fontSize:TYPE.data, color:T.teal }}>NP {fpFmt(sm.npTotal)}</span>
            <span title="RP — Removal of Permanent items" style={{ fontSize:TYPE.data, color:T.blue }}>RP {fpFmt(sm.rpTotal)}</span>
          </div>}
        </div>
        {["MTO", "MEL", "Manual"].filter(s => s !== "Manual" || showManual).map(s => {
          const v = sm.sources[s], t = fpTone(s);
          return (
            <div key={s} style={{ display:"flex", flexDirection:"column", gap:3, minWidth:150 }}>
              <span>{badge(s)}</span>
              <span style={{ fontFamily:T.mono, fontSize:15, fontWeight:700, color:t.c }}>{fpFmt(v.total)} tCO₂e</span>
              <span style={{ fontSize:TYPE.data, color:T.muted }}>{Math.round(pct(v.total))}% of total</span>
              <div style={{ display:"flex", height:4, borderRadius:2, overflow:"hidden", background:T.border, width:130 }}>
                <div style={{ width:barW(v.np, v.total)+"%", background:T.teal }}/><div style={{ width:barW(v.rp, v.total)+"%", background:T.blue }}/>
              </div>
              <div style={{ display:"flex", gap:10 }}>
                <span title="NP — New Permanently" style={{ fontFamily:T.mono, fontSize:11, fontWeight:600, color:T.teal }}>NP {fpFmt(v.np)}</span>
                <span title="RP — Removal of Permanent items" style={{ fontFamily:T.mono, fontSize:11, fontWeight:600, color:T.blue }}>RP {fpFmt(v.rp)}</span>
              </div>
            </div>
          );
        })}
        {sm.catBreakdown.length > 1 && <div style={{ flex:1, minWidth:180 }}>
          {sm.catBreakdown.slice(0, 4).map(({ cat, tco2e }, ci) => {
            const col = [T.teal, T.blue, T.purple, T.amber][ci % 4];
            return (
              <div key={cat} style={{ marginBottom:4 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:1 }}>
                  <span style={{ fontSize:TYPE.data, color:T.muted }}>{cat}</span>
                  <span style={{ fontFamily:T.mono, fontSize:TYPE.data, fontWeight:600, color:col }}>{tco2e.toFixed(2)}t</span>
                </div>
                <div style={{ height:3, borderRadius:2, background:T.border, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:barW(tco2e, total)+"%", background:col, borderRadius:2 }}/>
                </div>
              </div>
            );
          })}
        </div>}
      </div>

      {/* Entries — each labelled MTO / MEL / Manual, every line editable */}
      {entries.map(e => {
        const col = isCol(e.id);
        const sp  = entrySplit(e);
        return (
          <div key={e.id} style={{ borderTop:"1px solid "+T.border }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, padding:"7px 14px", background:T.surface2, flexWrap:"wrap" }}>
              <button className="hit" aria-expanded={!col} aria-label={(col ? "Expand " : "Collapse ") + tag(e)}
                onClick={() => setCollapsed(c => ({ ...c, [e.id]: !col }))}
                style={{ background:"transparent", border:"none", color:T.muted, cursor:"pointer", fontSize:12, padding:"2px 4px" }}>{col ? "▸" : "▾"}</button>
              <WasteInlineChipSelect ariaLabel={"Source of " + (e.label || "entry")} value={e.source}
                options={FP_SOURCES.map(s => ({ value:s, label:s }))}
                onChange={v => editEntry(e, "source", "Source", v)}
                chip={badge(e.source)}/>
              <div style={{ flex:1, minWidth:150 }}>
                <BudgetInput ariaLabel="Entry label" value={e.label} placeholder="Entry label"
                  onCommit={v => editEntry(e, "label", "Label", v)}/>
              </div>
              <span style={{ fontSize:TYPE.data, color:T.muted }}>
                {e.file ? e.file + " · " : ""}{e.addedAt ? "added " + fmtWhen(e.addedAt) + " · " : ""}{e.lines.length} line{e.lines.length !== 1 ? "s" : ""}
              </span>
              {(nz(sp.np) || nz(sp.rp)) && <span style={{ fontFamily:T.mono, fontSize:TYPE.data, color:T.muted }} title={FP_NPRP_HINT}>
                <span style={{ color:T.teal }}>NP {fpFmt(sp.np)}</span> · <span style={{ color:T.blue }}>RP {fpFmt(sp.rp)}</span>
              </span>}
              <span style={{ fontFamily:T.mono, fontSize:12, fontWeight:700, color:fpTone(e.source).c }}>{fpFmt(entryTotal(e))} tCO₂e</span>
              {armed === "entry:" + e.id
                ? <button className="hit" onClick={() => { arm(null); delEntry(e); }}
                    style={{ ...ghost, border:"1px solid "+T.redBd, color:T.red, fontWeight:600 }}>Sure? Click again</button>
                : <button className="hit" onClick={() => arm("entry:" + e.id)} aria-label={"Delete " + tag(e)} style={ghost}>Delete</button>}
            </div>

            {!col && (
              <div style={{ padding:"4px 14px 10px", overflowX:"auto" }}>
                {e.note && <p style={{ margin:"4px 0 6px", fontSize:11, color:T.muted, lineHeight:1.5 }}>{e.note}</p>}
                <div style={{ minWidth:640 }}>
                  <div style={{ display:"grid", gridTemplateColumns:GRID, alignItems:"center", padding:"6px 0",
                    borderBottom:"1px solid "+T.border }}>
                    <span style={th}>Category</span><span style={th} title={FP_NPRP_HINT}>NP / RP</span>
                    <span style={{ ...th, textAlign:"right" }}>Rows</span><span style={{ ...th, textAlign:"right" }}>tCO₂e</span>
                    <span style={th}>Note</span><span/>
                  </div>
                  {e.lines.map(l => {
                    const lt = tag(e) + " — " + (l.category || "line");
                    return (
                      <div key={l.id} style={{ display:"grid", gridTemplateColumns:GRID, alignItems:"center", padding:"2px 0",
                        borderBottom:"1px solid "+T.rowBd }}>
                        <BudgetInput ariaLabel={"Category, " + lt} list="fp-cat-list" value={l.category} placeholder="Category…"
                          onCommit={v => editLine(e, l, "category", "Category", v)}/>
                        <WasteInlineChipSelect ariaLabel={"NP or RP, " + lt} value={l.mhc || ""}
                          options={[{ value:"NP", label:"NP" }, { value:"RP", label:"RP" }, { value:"", label:"—" }]}
                          onChange={v => editLine(e, l, "mhc", "NP/RP", v)} chip={mhcChip(l.mhc)}/>
                        <span style={{ textAlign:"right", fontFamily:T.mono, fontSize:11, color:T.muted, padding:"0 6px" }}>{l.rows != null ? l.rows : "—"}</span>
                        <BudgetInput num mono align="right" ariaLabel={"tCO₂e, " + lt} value={l.tco2e}
                          onCommit={v => editLine(e, l, "tco2e", "tCO₂e", v, fpDisp)}/>
                        <BudgetInput ariaLabel={"Note, " + lt} value={l.note} placeholder="Note…"
                          onCommit={v => editLine(e, l, "note", "Note", v)}/>
                        {armed === "line:" + l.id
                          ? <button className="hit" onClick={() => { arm(null); delLine(e, l); }}
                              aria-label={"Confirm delete line, " + lt} style={{ fontSize:11, color:T.red, background:"transparent", border:"none", cursor:"pointer", fontWeight:600, padding:"4px 2px" }}>Sure?</button>
                          : <button className="hit" onClick={() => arm("line:" + l.id)} aria-label={"Delete line, " + lt}
                              style={{ fontSize:14, color:T.muted, background:"transparent", border:"none", cursor:"pointer", padding:"2px 8px", lineHeight:1 }}>×</button>}
                      </div>
                    );
                  })}
                  {e.lines.length === 0 && <div style={{ padding:"10px 6px", fontSize:11, color:T.muted }}>No lines — add one below.</div>}
                </div>
                <button className="hit" onClick={() => addLine(e)} style={{ ...ghost, marginTop:8 }}>+ Add line</button>
              </div>
            )}
          </div>
        );
      })}
      <div style={{ padding:"7px 14px", borderTop:"1px solid "+T.border, fontSize:TYPE.data, color:T.muted, lineHeight:1.5 }}>
        NP — New Permanently · RP — Removal of Permanent items. Entries are snapshots taken when they were added; re-running a calculation does not change them.
      </div>
    </div>
  );
}

// ── Session cache — survives React remounts (key changes) within the same tab ─
// Keyed by project ID so switching projects and back restores the right rows.
const _fpRowCache = new Map(); // projectId → { allRows, mtoRows, melRows }

function FootprintTab({ project, onChange, onOpenDashboard, active = true }) {
  const [step, setStep]           = useState("upload");
  const [fileName, setFileName]   = useState(project.footprintFile || "");
  const [sheetMetas, setSheetMetas] = useState(project.footprintMeta || []);
  const [result, setResult] = useState(() => {
    const fp = project.footprint;
    if (!fp) return null;
    const cached = _fpRowCache.get(project.id);
    if (cached && cached.allRows && cached.allRows.length) {
      return { ...fp, allRows: cached.allRows, mtoRows: cached.mtoRows, melRows: cached.melRows };
    }
    return fp;
  });
  const [suggestions, setSuggestions] = useState({});
  const [corOverrides, setCorOverrides]   = useState(project.footprintCorOverrides || {});
  const [overrideHistory, setOverrideHistory] = useState([project.footprintCorOverrides || {}]);
  const [historyIdx, setHistoryIdx]           = useState(0);
  const [overrideInput, setOverrideInput] = useState({});  // rowKey -> typed string
  const [remapSelections, setRemapSelections] = useState({});  // unknownCode -> selectedReplacement
  const [toast, setToast] = useState("");
  // "Add to dashboard" panel — per source (MTO / MEL): include?, entry label, and
  // what to do if the same file's entry is already on the dashboard.
  const [addOpen,  setAddOpen]  = useState(false);
  const [addSel,   setAddSel]   = useState({});   // src -> false when unticked
  const [addLabel, setAddLabel] = useState({});   // src -> typed label
  const [addMode,  setAddMode]  = useState({});   // src -> "add" | "replace"
  const [armedAdd, armAdd]      = useArmedConfirm(); // "add" once the destructive Replace has been armed
  const projectRef = React.useRef(project);        // always the latest project, for async worker callbacks
  projectRef.current = project;
  const [view, setView]   = useState("summary");
  const [dFilter, setDFilter] = useState("ALL");
  const [dSearch, setDSearch] = useState("");
  const [colHighlight, setColHighlight] = useState(null);  // "sheetName|colName"
  const hlTimer     = React.useRef(null);
  const wbRef       = React.useRef(null);      // raw ArrayBuffer kept for re-calc
  const workerRef   = React.useRef(null);
  const [workerBusy, setWorkerBusy]   = useState(false);
  const [workerPct, setWorkerPct]     = useState(0);
  const [workerLabel, setWorkerLabel] = useState("");

  // spawn / reuse worker
  const getWorker = () => {
    if (workerRef.current) return workerRef.current;
    const w = new Worker(new URL("./fpWorker.js", import.meta.url));
    workerRef.current = w;
    return w;
  };
  const killWorker = () => {
    if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    setWorkerBusy(false); setWorkerPct(0); setWorkerLabel("");
  };

  // ── Keyboard Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z for undo/redo ─────────────────
  React.useEffect(() => {
    const handler = e => {
      // This tab stays mounted (display:none) while other tabs are showing, so only
      // react when it is the visible one — otherwise Ctrl+Z typed into a Dashboard
      // budget cell would be swallowed and would silently step COR overrides back.
      if (!active || step !== "result") return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
      if ((e.key === "z" && e.shiftKey) || e.key === "y") { e.preventDefault(); doRedo(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });  // no dep array — captures latest closure vals via doUndo/doRedo refs

  // Keep session cache up-to-date whenever rows are in memory
  React.useEffect(() => {
    if (result && result.allRows && result.allRows.length > 0) {
      _fpRowCache.set(project.id, {
        allRows: result.allRows,
        mtoRows: result.mtoRows,
        melRows: result.melRows,
      });
    }
  }, [result]);

  // displayResult = base result with overrides applied
  const displayResult = React.useMemo(
    () => applyOverrides(result, corOverrides),
    [result, corOverrides]
  );

  // ── Highlight + scroll to a mapped column ───────────────────────────────────
  const highlightCol = (sheetName, colName) => {
    if (!colName) return;
    if (hlTimer.current) clearTimeout(hlTimer.current);
    const key = sheetName + "|" + colName;
    setColHighlight(key);
    setTimeout(() => {
      const id = "fp-col-" + (sheetName + "-" + colName).replace(/[^a-zA-Z0-9]/g, "_");
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }, 40);
    hlTimer.current = setTimeout(() => setColHighlight(null), 2000);
  };

  // ── Excel export — MTO sheet + MEL sheet + Summary sheet ────────────────────
  const exportXLSX = () => {
    if (!displayResult || !displayResult.allRows || !displayResult.allRows.length) {
      setToast("No row data — upload and calculate first.");
      setTimeout(() => setToast(""), 3000);
      return;
    }
    try {
      const wb  = XLSX.utils.book_new();
      const now = new Date();
      const slug = (project.name||"footprint").replace(/[^a-z0-9]/gi,"_").toLowerCase();

      // ── Cell helpers (no style — community edition ignores s: anyway) ────────
      const s  = v => ({ v: v == null ? "" : String(v),        t: "s" });
      const n  = (v, fmt)  => ({ v: Number(v),                 t: "n", z: fmt  || "0.00" });
      const n6 = v         => ({ v: Number(v),                 t: "n", z: "0.000000" });
      const n2 = v         => ({ v: Number(v),                 t: "n", z: "0.00" });
      const n4 = v         => ({ v: Number(v),                 t: "n", z: "0.0000" });
      const d  = v         => ({ v,                            t: "d", z: "DD/MM/YYYY HH:MM" });
      const hdr = v        => ({ v: String(v),                 t: "s" });
      // empty cell
      const e  = ()        => ({ v: "",                        t: "s" });

      const setW = (ws, widths) => { ws["!cols"] = widths.map(w => ({ wch: w })); };

      // ── MTO sheet ────────────────────────────────────────────────────────────
      const mtoRows = displayResult.allRows.filter(r => r.source === "MTO");
      const mtoData = [
        [ hdr("COR Code"), hdr("Original COR Code"), hdr("Category"),
          hdr("Weight Item Description"), hdr("Material"),
          hdr("Mod. Handling Code"), hdr("Gross Dry Weight (kg)"),
          hdr("Emission Factor (tCO2e/tonne)"), hdr("Emission (tCO2e)"), hdr("Status") ],
        ...mtoRows.map(r => [
          s(r.cor),
          s(r._originalCor || r.cor),
          s(r.category),
          s(r.desc),
          s(r.material),
          s(r.mhc),
          r.weight        != null ? n2(r.weight)       : e(),
          r.emissionFactor!= null ? n4(r.emissionFactor): e(),
          r.emissionTco2e != null ? n6(r.emissionTco2e) : e(),
          s(r.status),
        ]),
        [ s("TOTAL"), e(), e(), e(), e(), e(), e(),
          s("TOTAL MTO (tCO2e)"), n6(displayResult.mtoTotal || 0), e() ],
      ];
      const wsMTO = XLSX.utils.aoa_to_sheet(mtoData);
      setW(wsMTO, [12, 16, 20, 42, 22, 16, 22, 24, 18, 10]);
      XLSX.utils.book_append_sheet(wb, wsMTO, "MTO");

      // ── MEL sheet ────────────────────────────────────────────────────────────
      const melRows = displayResult.allRows.filter(r => r.source === "MEL");
      const melData = [
        [ hdr("COR Code"), hdr("Original COR Code"), hdr("Category"),
          hdr("Equipment Type Description"),
          hdr("Mod. Handling Code"), hdr("Gross Dry Weight (kg)"),
          hdr("Emission Factor (tCO2e/tonne)"), hdr("Emission (tCO2e)"), hdr("Status") ],
        ...melRows.map(r => [
          s(r.cor),
          s(r._originalCor || r.cor),
          s(r.category),
          s(r.desc),
          s(r.mhc),
          r.weight        != null ? n2(r.weight)        : e(),
          r.emissionFactor!= null ? n4(r.emissionFactor): e(),
          r.emissionTco2e != null ? n6(r.emissionTco2e) : e(),
          s(r.status),
        ]),
        [ s("TOTAL"), e(), e(), e(), e(), e(),
          s("TOTAL MEL (tCO2e)"), n6(displayResult.melTotal || 0), e() ],
      ];
      const wsMEL = XLSX.utils.aoa_to_sheet(melData);
      setW(wsMEL, [12, 16, 20, 52, 16, 22, 24, 18, 10]);
      XLSX.utils.book_append_sheet(wb, wsMEL, "MEL");

      // ── Summary sheet ────────────────────────────────────────────────────────
      const summData = [
        [ hdr("Environmental Budget Summary"), e() ],
        [ s("Project"),   s(project.name    || "") ],
        [ s("Company"),   s(project.company || "") ],
        [ s("Contract"),  s(project.contract|| "") ],
        [ s("Type"),      s(project.type    || "") ],
        [ s("Phase"),     s(project.phase   || "") ],
        [ s("Exported"),  d(now)                   ],
        [ e(), e() ],
        [ hdr("Section"),                   hdr("Total (tCO2e)") ],
        [ s("MTO — Material Take-Off"),     n6(displayResult.mtoTotal || 0) ],
        [ s("MEL — Material Equipment List"),n6(displayResult.melTotal || 0) ],
        [ s("COMBINED TOTAL"),              n6(displayResult.combined  || 0) ],
        [ e(), e() ],
        [ s("MTO rows"),   n(mtoRows.length, "0") ],
        [ s("MEL rows"),   n(melRows.length, "0") ],
        [ s("Total rows"), n(mtoRows.length + melRows.length, "0") ],
      ];
      const wsSumm = XLSX.utils.aoa_to_sheet(summData);
      setW(wsSumm, [38, 22]);
      XLSX.utils.book_append_sheet(wb, wsSumm, "Summary");

      // ── Download — XLSX.write returns ArrayBuffer; Blob accepts ArrayBuffer ──
      const buf  = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = slug + "_environmental_budget.xlsx";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      setToast("Excel downloaded ✓");
      setTimeout(() => setToast(""), 2000);

    } catch (err) {
      console.error("Excel export error:", err);
      setToast("Export failed: " + err.message);
      setTimeout(() => setToast(""), 4000);
    }
  };

  // ── File intake — worker-based ───────────────────────────────────────────────
  const ingestFile = async (file) => {
    killWorker();
    setFileName(file.name);
    setWorkerBusy(true); setWorkerPct(5); setWorkerLabel("Reading file…");
    const buf = await file.arrayBuffer();
    wbRef.current = buf;                       // store raw buffer, not parsed wb
    const w = getWorker();
    w.onmessage = e => {
      const { type, sheetMetas: metas, pct, label, message } = e.data;
      if (type === "PROGRESS") { setWorkerPct(pct); setWorkerLabel(label); }
      else if (type === "DETECT_DONE") {
        setWorkerBusy(false);
        if (!metas || metas.length === 0) {
          setResult({ success: false, fatalError: "No sheets with usable column headers found." });
          setStep("result");
        } else {
          setSheetMetas(metas); setResult(null); setSuggestions({}); setStep("mapping");
        }
      } else if (type === "ERROR") {
        setWorkerBusy(false);
        setResult({ success: false, fatalError: "Could not read file: " + message });
        setStep("result");
      }
    };
    w.postMessage({ type: "DETECT", buffer: buf, fileName: file.name }, [buf.slice(0)]);
  };
  const onFile = e => { const f = e.target.files && e.target.files[0]; if (f) { ingestFile(f); e.target.value = ""; } };
  const onDrop = e => { e.preventDefault(); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) ingestFile(f); };



  const setMapping = (sheetName, field, value) => {
    setSheetMetas(prev => prev.map(s =>
      s.name === sheetName ? { ...s, mapping: { ...s.mapping, [field]: value || null } } : s
    ));
  };
  const setSheetType = (sheetName, type) => {
    setSheetMetas(prev => prev.map(s => {
      if (s.name !== sheetName) return s;
      const m = autoMapHeaders(s.headers, type);
      return { ...s, type, mapping: m.mapping, confidence: m.confidence };
    }));
  };
  const toggleInclude = (sheetName) => {
    setSheetMetas(prev => prev.map(s =>
      s.name === sheetName ? { ...s, include: !s.include } : s
    ));
  };
  const setHeaderRow = (sheetName, rowIdx) => {
    setSheetMetas(prev => prev.map(s => {
      if (s.name !== sheetName) return s;
      const rawPreview = s.rawPreview || [];
      if (!rawPreview[rowIdx]) return s;
      const { headers, sampleRows } = parseSheetFromRow(rawPreview, rowIdx);
      const visibleHeaders = headers.filter(h => !h.startsWith("_col"));
      const mto = autoMapHeaders(visibleHeaders, "MTO");
      const mel = autoMapHeaders(visibleHeaders, "MEL");
      const best = s.type === "MEL" ? mel : mto;
      return { ...s, headerRowIdx: rowIdx, headers: visibleHeaders, sampleRows,
               mapping: best.mapping, confidence: best.confidence, aiMapped: false };
    }));
  };

  // ── Run calculation — worker-based ──────────────────────────────────────────
  const doCalc = () => {
    if (!wbRef.current) return;
    killWorker();
    setWorkerBusy(true); setWorkerPct(5); setWorkerLabel("Preparing…");
    const w = getWorker();
    w.onmessage = e => {
      const { type, result: cal, pct, label, message } = e.data;
      if (type === "PROGRESS") { setWorkerPct(pct); setWorkerLabel(label); }
      else if (type === "CALC_DONE") {
        setWorkerBusy(false);
        setResult(cal); setView("summary"); setStep("result");
        setCorOverrides({});
        setAddOpen(false); setAddSel({}); setAddLabel({}); setAddMode({});
        // A calculation never touches the dashboard budget — only "Add to dashboard"
        // does, and that appends. projectRef (not the closure's `project`) so edits
        // made to the dashboard budget while the worker ran are not overwritten.
        onChange({ ...projectRef.current, footprint: stripForSave(cal),
                   footprintFile: fileName,
                   footprintMeta: sheetMetas, footprintSuggestions: {}, footprintCorOverrides: {} });
        setSuggestions({});
      } else if (type === "ERROR") {
        setWorkerBusy(false);
        setResult({ success: false, fatalError: "Calculation failed: " + message });
        setStep("result");
      }
    };
    // Transfer a copy so the original buffer stays for potential re-calc
    const bufCopy = wbRef.current.slice(0);
    w.postMessage({ type: "CALC", buffer: bufCopy, sheetMetas }, [bufCopy]);
  };

  // ── COR override helpers ─────────────────────────────────────────────────────
  // ── History-aware override commit ────────────────────────────────────────────
  const commitOverrides = (upd, msg) => {
    setCorOverrides(upd);
    // Truncate future history if we branched
    const newHist = [...overrideHistory.slice(0, historyIdx + 1), upd];
    setOverrideHistory(newHist);
    setHistoryIdx(newHist.length - 1);
    onChange({ ...project, footprint: stripForSave(result), footprintCorOverrides: upd });
    if (msg) { setToast(msg); setTimeout(() => setToast(""), 2500); }
  };
  const doUndo = () => {
    if (historyIdx <= 0) return;
    const prev = overrideHistory[historyIdx - 1];
    setHistoryIdx(historyIdx - 1);
    setCorOverrides(prev);
    onChange({ ...project, footprint: stripForSave(result), footprintCorOverrides: prev });
    setToast("Undo (" + (historyIdx - 1) + " steps back)");
    setTimeout(() => setToast(""), 1800);
  };
  const doRedo = () => {
    if (historyIdx >= overrideHistory.length - 1) return;
    const next = overrideHistory[historyIdx + 1];
    setHistoryIdx(historyIdx + 1);
    setCorOverrides(next);
    onChange({ ...project, footprint: stripForSave(result), footprintCorOverrides: next });
    setToast("Redo");
    setTimeout(() => setToast(""), 1800);
  };
  const setOverride = (rowKey, corCode) => {
    if (!COR_MAP[corCode]) return;
    const upd = { ...corOverrides, [rowKey]: corCode };
    setOverrideInput(p => ({ ...p, [rowKey]: corCode }));
    commitOverrides(upd, null);
  };
  const clearOverride = (rowKey) => {
    const upd = { ...corOverrides };
    delete upd[rowKey];
    setOverrideInput(p => { const n = {...p}; delete n[rowKey]; return n; });
    commitOverrides(upd, null);
  };
  const resetAllOverrides = () => {
    if (Object.keys(corOverrides).length === 0) return;
    if (!window.confirm("Clear all " + Object.keys(corOverrides).length + " override(s)? This can be undone with Ctrl+Z.")) return;
    commitOverrides({}, "All overrides cleared");
    setOverrideInput({});
    setRemapSelections({});
  };

  // Apply a remap to ALL rows with a given original COR code
  // Uses result.allRows (ground truth) + corOverrides directly — never derived state
  const applyRemap = (fromCode, toCode) => {
    if (!COR_MAP[toCode]) return;
    const baseRows = (result && result.allRows) || [];
    // All rows whose ORIGINAL cor code matches (regardless of current override state)
    const targets = baseRows.filter(r => r.cor === fromCode);
    if (targets.length === 0) return;
    const upd = { ...corOverrides };
    targets.forEach(r => { upd[r.sheet + "|" + r.rowNum] = toCode; });
    const n = targets.length;
    commitOverrides(upd, n + " row" + (n !== 1 ? "s" : "") + " remapped → " + toCode);
  };

  // ── Add to dashboard ─────────────────────────────────────────────────────────
  // ADDITIVE: appends one itemised entry per source (MTO / MEL) to the dashboard
  // budget. Existing entries — including any the user has since edited — are kept.
  // The only way an earlier entry changes is the explicit, armed "Replace" choice
  // offered when an entry for that source from the same file (or an earlier
  // pre-entries summary) is already there.
  const flash = (msg, ms = 2500) => { setToast(msg); setTimeout(() => setToast(""), ms); };
  const resetAdd = () => { setAddSel({}); setAddLabel({}); setAddMode({}); armAdd(null); };
  const closeAdd = () => { setAddOpen(false); resetAdd(); };
  const openAdd = () => {
    if (addOpen) return closeAdd();
    if (!displayResult) return flash("No result to add yet.", 2000);
    if (!displayResult.success) return flash("Calculation has errors — cannot add.");
    resetAdd(); setAddOpen(true);
  };
  const dupIn = (list, src) => [...list].reverse().find(e => e.source === src && (e.legacy || (fileName && e.file === fileName)));
  const baseName = (fileName || "Workbook").replace(/\.[^.]+$/, "");
  // The badge already says MTO / MEL, so the default label is just the workbook name
  // ("(2)", "(3)"… if that name is already used for this source).
  const defaultLabel = (list, src) => {
    const dup = dupIn(list, src);
    if (addMode[src] === "replace" && dup) return dup.label || baseName;
    let label = baseName, n = 2;
    while (list.some(e => e.source === src && e.label === label)) label = baseName + " (" + (n++) + ")";
    return label;
  };
  const lineTxt = l => (l.category || "—") + " · " + (l.mhc || "—") + " · " + fpDisp(l.tco2e);
  const confirmAdd = (sources) => {
    const chosen = sources.filter(s => addSel[s.src] !== false);
    if (!chosen.length) return;
    const base = projectRef.current;
    let next = fpEntriesOf(base);
    const now  = new Date().toISOString();
    const logs = [];
    chosen.forEach(s => {
      const dup = dupIn(next, s.src);
      const replacing = addMode[s.src] === "replace" && dup;
      const label = (addLabel[s.src] || "").trim() || defaultLabel(next, s.src);
      const entry = { id: fpUid(), source: s.src, label, file: fileName, addedAt: now,
        ...(s.totalsOnly ? { note: "Totals only — row detail wasn't available (added after a reload). Re-upload the workbook for the category × NP/RP breakdown." } : {}),
        lines: s.lines.map(l => ({ ...l, id: fpUid() })) };
      next = replacing ? next.map(e => e.id === dup.id ? entry : e) : [...next, entry];
      const oldTot = replacing ? dup.lines.reduce((a, l) => a + fpN(l.tco2e), 0) : 0;
      logs.push({
        id: fpUid(), ts: now,
        action: replacing ? "Edited budget entry" : "Added budget entry",
        detail: s.src + " · " + label,
        fields: replacing ? [
          { k: "Source", v: s.src },
          { k: "File",   v: fileName || "—" },
          { k: "Lines",  from: String(dup.lines.length), to: String(s.lines.length) },
          { k: "tCO₂e",  from: fpDisp(oldTot), to: fpDisp(s.tco2e) },
          { k: "Replaced — discarded lines", v: dup.lines.length ? dup.lines.slice(0, 10).map(lineTxt).join("; ") + (dup.lines.length > 10 ? "; +" + (dup.lines.length - 10) + " more" : "") : "none" },
        ] : [
          { k: "Source", v: s.src },
          { k: "File",   v: fileName || "—" },
          { k: "Lines",  v: String(s.lines.length) },
          { k: "tCO₂e",  v: fpDisp(s.tco2e) },
        ],
      });
    });
    onChange({
      ...base,
      // Keep the tab's own working state saved with the same call, so this is
      // self-contained and can't race the worker's onChange.
      footprint:             stripForSave(result),
      footprintCorOverrides: corOverrides,
      footprintMeta:         sheetMetas,
      footprintFile:         fileName,
      footprintEntries:      next,
      footprintSummary:      fpSummaryFromEntries(next),
      changelog:             [...(base.changelog || []), ...logs],
    });
    closeAdd();
    flash(chosen.map(s => s.src).join(" + ") + " added to the dashboard budget ✓ — " + fpFmt(chosen.reduce((a, s) => a + s.tco2e, 0)) + " tCO₂e");
  };

  // ── Session-only notice for row table ──────────────────────────────────────────
  // If result was loaded from persisted project.footprint it won't have allRows.
  const hasRows = displayResult && displayResult.allRows && displayResult.allRows.length > 0;

  // ── AI COR suggestion ────────────────────────────────────────────────────────

  // ── Colour helpers ───────────────────────────────────────────────────────────
  const CC = { Architect:{bg:T.slateBg,c:T.slate,bd:T.slateBd}, Instrument:{bg:T.blueBg,c:T.blue,bd:T.blueBd},
    Electro:{bg:T.amberBg,c:T.amber,bd:T.amberBd}, HVAC:{bg:T.tealBg,c:T.teal,bd:T.tealBd},
    "Surface treatment":{bg:T.purpleBg,c:T.purple,bd:T.purpleBd}, Mechanical:{bg:T.greenBg,c:T.green,bd:T.greenBd},
    Piping:{bg:T.redBg,c:T.red,bd:T.redBd}, Structure:{bg:T.slateBg,c:T.slate,bd:T.slateBd},
    Material:{bg:T.tealBg,c:T.tealDark,bd:T.tealBd}, Safety:{bg:T.amberBg,c:T.amber,bd:T.amberBd},
    Insulation:{bg:T.blueBg,c:T.blue,bd:T.blueBd} };
  const catC = cat => CC[cat] || { bg: T.slateBg, c: T.slate, bd: T.slateBd };
  const fmt  = v => {
    if (v === null || v === undefined || isNaN(Number(v))) return "—";
    const n = Number(v);
    return n >= 1 ? n.toFixed(3) + " tCO₂e" : (n * 1000).toFixed(2) + " kgCO₂e";
  };

  // shared button style
  const btnSm = (active, ac, bg, bd) => ({
    padding: "5px 12px", borderRadius: 5, fontSize: 11, fontWeight: 500, cursor: "pointer",
    border: "1px solid " + (active ? bd : T.border),
    background: active ? bg : "transparent",
    color: active ? ac : T.muted, fontFamily: T.sans
  });

  // ════════════════════════════════════════════════════════════════════════════
  // STEP 1 — UPLOAD
  // ════════════════════════════════════════════════════════════════════════════
  // ── Worker loading overlay (shown during detect AND calc) ───────────────────
  if (workerBusy) {
    return (
      <div style={{ padding: "2.5rem 1.5rem", textAlign: "center", maxWidth: 400, margin: "0 auto" }}>
        <div style={{ fontSize: 36, marginBottom: 14 }}>⚙️</div>
        <p style={{ fontSize: 15, fontWeight: 700, color: T.teal, margin: "0 0 6px" }}>
          {workerLabel || "Processing…"}
        </p>
        <p style={{ fontSize: 12, color: T.muted, margin: "0 0 6px" }}>{fileName}</p>
        {/* Progress bar */}
        <div style={{ maxWidth: 320, margin: "0 auto 14px", height: 8, borderRadius: 4,
          background: T.border, overflow: "hidden" }}>
          <div style={{ height: "100%", width: workerPct + "%", background: T.teal,
            borderRadius: 4, transition: "width 0.4s ease" }} />
        </div>
        {/* Do-not-navigate warning */}
        <div style={{ padding: "8px 16px", borderRadius: 7, background: T.amberBg,
          border: "1px solid " + T.amberBd, marginBottom: 14, display: "inline-block" }}>
          <span style={{ fontSize: 12, color: T.amber, fontWeight: 600 }}>
            ⚠ Please stay on this tab until complete
          </span>
        </div>
        <div>
          <button onClick={killWorker}
            style={{ padding: "5px 14px", borderRadius: 6, border: "1px solid " + T.border,
              background: "transparent", color: T.muted, fontSize: 11, cursor: "pointer", fontFamily: T.sans }}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (step === "upload" && !result) {
    return (
      <div style={{ padding: "1.5rem" }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 700, color: T.teal }}>Environmental Budget</h2>
        <p style={{ margin: "0 0 1.5rem", fontSize: 12, color: T.muted }}>
          Upload any MTO or MEL workbook — column names are matched automatically.
        </p>
        <label onDragOver={e => e.preventDefault()} onDrop={onDrop}
          style={{ display: "block", border: "2px dashed " + T.border, borderRadius: 12,
            padding: "3rem 2rem", textAlign: "center", background: T.surface, cursor: "pointer" }}>
          <input type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: "none" }} />
          <div style={{ fontSize: 36, marginBottom: 10 }}>📊</div>
          <p style={{ fontSize: 14, fontWeight: 600, color: T.text, margin: "0 0 8px" }}>Drop workbook or click to browse</p>
          <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>Supports any column naming — auto-detects MTO and MEL sheets</p>
        </label>
        {result && !result.success && (
          <div style={{ marginTop: "1rem", padding: "1rem", background: T.redBg, border: "1px solid " + T.redBd, borderRadius: 8 }}>
            <p style={{ fontSize: 12, fontWeight: 600, color: T.red, margin: 0 }}>{result.fatalError}</p>
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // STEP 2 — MAPPING REVIEW
  // ════════════════════════════════════════════════════════════════════════════
  if (step === "mapping") {
    const includedSheets = sheetMetas.filter(s => s.include);
    const canCalc = includedSheets.length > 0;

    const MTO_FIELDS = [
      { key: "desc",   label: "Description",    req: true,  color: T.blue,   bg: T.blueBg,   bd: T.blueBd   },
      { key: "mat",    label: "Material",        req: false, color: T.slate,  bg: T.slateBg,  bd: T.slateBd  },
      { key: "cor",    label: "COR Code",        req: true,  color: T.teal,   bg: T.tealBg,   bd: T.tealBd   },
      { key: "mhc",    label: "Handling Code",   req: true,  color: T.purple, bg: T.purpleBg, bd: T.purpleBd },
      { key: "weight", label: "Weight (kg)",     req: true,  color: T.amber,  bg: T.amberBg,  bd: T.amberBd  },
    ];
    const MEL_FIELDS = [
      { key: "desc",   label: "Description",     req: true,  color: T.blue,   bg: T.blueBg,   bd: T.blueBd   },
      { key: "cor",    label: "COR Code",         req: true,  color: T.teal,   bg: T.tealBg,   bd: T.tealBd   },
      { key: "mhc",    label: "Handling Code",    req: true,  color: T.purple, bg: T.purpleBg, bd: T.purpleBd },
      { key: "weight", label: "Weight (kg)",      req: true,  color: T.amber,  bg: T.amberBg,  bd: T.amberBd  },
    ];
    const getFields = type => type === "MEL" ? MEL_FIELDS : MTO_FIELDS;

    return (
      <div style={{ padding: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", flexWrap: "wrap", gap: 8 }}>
          <div>
            <h2 style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: T.teal }}>Map columns</h2>
            <p style={{ margin: 0, fontSize: 11, color: T.muted }}>{fileName} · Click a field tag to jump to its column · Click a row number to set as header</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <label style={{ ...btnSm(false), display: "inline-flex", alignItems: "center", padding: "6px 14px" }}>
              Different file<input type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: "none" }} />
            </label>
            <button onClick={doCalc} disabled={!canCalc || workerBusy}
              style={{ padding: "7px 20px", borderRadius: 6, border: "none",
                background: canCalc && !workerBusy ? T.teal : T.border,
                color: canCalc && !workerBusy ? "#fff" : T.muted,
                fontSize: 13, fontWeight: 600, cursor: canCalc && !workerBusy ? "pointer" : "not-allowed", minHeight: 34 }}>
              Calculate →
            </button>
          </div>
        </div>

        {sheetMetas.map(sm => {
          const fields    = getFields(sm.type);
          const reqFields = fields.filter(f => f.req);
          const mappedReq = reqFields.filter(f => sm.mapping[f.key]).length;
          const colToKey  = {};
          Object.entries(sm.mapping).forEach(([fk, col]) => { if (col) colToKey[col] = fk; });

          return (
            <div key={sm.name} style={{ marginBottom: "1.25rem", background: T.surface, borderRadius: 10,
              border: "1px solid " + (sm.include ? T.border : T.faint),
              opacity: sm.include ? 1 : 0.5, overflow: "hidden" }}>

              {/* Card header */}
              <div style={{ padding: "10px 16px", background: T.surface2, borderBottom: "1px solid " + T.border,
                display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <input type="checkbox" checked={sm.include} onChange={() => toggleInclude(sm.name)}
                  style={{ width: 16, height: 16, cursor: "pointer", accentColor: T.teal }} />
                <span style={{ fontFamily: T.mono, fontSize: 13, fontWeight: 700, color: T.text }}>{sm.name}</span>
                <span style={{ fontFamily: T.mono, fontSize: 10, color: T.faint }}>{sm.totalRows} rows</span>
                <div style={{ display: "flex", borderRadius: 6, overflow: "hidden", border: "1px solid " + T.border }}>
                  {["MTO", "MEL"].map(t => (
                    <button key={t} onClick={() => setSheetType(sm.name, t)}
                      style={{ padding: "5px 14px", fontSize: 11, fontWeight: 600, cursor: "pointer", border: "none",
                        background: sm.type === t ? T.teal : "transparent",
                        color: sm.type === t ? "#fff" : T.muted, minHeight: 30 }}>{t}</button>
                  ))}
                </div>
                <span style={{ fontFamily: T.mono, fontSize: 10, padding: "3px 10px", borderRadius: 10,
                  background: mappedReq === reqFields.length ? T.greenBg : mappedReq > 0 ? T.amberBg : T.redBg,
                  color: mappedReq === reqFields.length ? T.green : mappedReq > 0 ? T.amber : T.red,
                  border: "1px solid " + (mappedReq === reqFields.length ? T.greenBd : mappedReq > 0 ? T.amberBd : T.redBd) }}>
                  {mappedReq}/{reqFields.length} required fields
                </span>

              </div>

              {/* ── Unified table: row picker + field selectors + data preview ── */}
              {(() => {
                const rawPrev = sm.rawPreview || [];
                const hIdx    = sm.headerRowIdx != null ? sm.headerRowIdx : 0;
                const visHdrs = sm.headers.filter(h => !h.startsWith("_col"));
                // All raw preview rows (clickable to change header)
                const dataSamples = sm.sampleRows || [];
                if (visHdrs.length === 0 && rawPrev.length === 0) {
                  return (
                    <div style={{ padding: "1rem", color: T.muted, fontSize: 12, textAlign: "center" }}>
                      No columns detected — try a different file.
                    </div>
                  );
                }
                const ROW_COL_W = 46; // px width of row-number column
                return (
                  <div>
                    {/* ── Field tag bar: clickable pill + dropdown per field ── */}
                    <div style={{ padding: "8px 14px", borderTop: "1px solid " + T.border,
                      borderBottom: "1px solid " + T.border, background: T.surface2,
                      display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
                      {fields.map(f => {
                        const col   = sm.mapping[f.key];
                        const isLit = colHighlight === (sm.name + "|" + col);
                        const miss  = f.req && !col;
                        return (
                          <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            {/* Clickable pill — jumps to column */}
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 5,
                              padding: "5px 10px 5px 8px", borderRadius: 20, userSelect: "none",
                              cursor: col ? "pointer" : "default",
                              border: "2px solid " + (isLit ? f.color : col ? f.bd : miss ? T.redBd : T.border),
                              background: isLit ? f.color : col ? f.bg : T.surface,
                              transition: "all 0.15s", minHeight: 30 }}
                              onClick={() => highlightCol(sm.name, col)}>
                              <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0,
                                background: isLit ? "#fff" : col ? f.color : miss ? T.red : T.faint }} />
                              <span style={{ fontSize: 11, fontWeight: 700,
                                color: isLit ? "#fff" : col ? f.color : miss ? T.red : T.faint }}>
                                {f.label}
                              </span>
                              {miss && <span style={{ fontSize:TYPE.data, color: T.red }}>*</span>}
                              {col && <>
                                <span style={{ fontSize: 10, fontFamily: T.mono,
                                  color: isLit ? "#ffffffcc" : f.color, opacity: 0.85,
                                  maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  → {col}
                                </span>
                                <span onClick={e => { e.stopPropagation(); setMapping(sm.name, f.key, ""); }}
                                  style={{ fontSize: 14, color: isLit ? "#fff" : f.color,
                                    cursor: "pointer", paddingLeft: 2, lineHeight: 1, opacity: 0.7 }}>×</span>
                              </>}
                            </div>
                            {/* Dropdown below the pill */}
                            <select value={col || ""}
                              onChange={e => {
                                const newCol = e.target.value;
                                setSheetMetas(prev => prev.map(s => {
                                  if (s.name !== sm.name) return s;
                                  const m = { ...s.mapping };
                                  Object.keys(m).forEach(k => {
                                    if (m[k] === col && k === f.key) m[k] = null;
                                    if (m[k] === newCol && k !== f.key) m[k] = null;
                                  });
                                  m[f.key] = newCol || null;
                                  return { ...s, mapping: m };
                                }));
                                if (newCol) setTimeout(() => highlightCol(sm.name, newCol), 50);
                              }}
                              style={{ padding: "5px 8px", fontSize: 11, borderRadius: 6, minHeight: 30,
                                cursor: "pointer", maxWidth: 220,
                                border: "1px solid " + (col ? f.bd : miss ? T.redBd : T.border),
                                background: col ? f.bg : T.surface,
                                color: col ? f.color : T.muted, fontWeight: col ? 600 : 400 }}>
                              <option value="">— select column —</option>
                              {sm.headers.filter(h => !h.startsWith("_col")).map(h => (
                                <option key={h} value={h}>{h}</option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                      <span style={{ marginLeft: "auto", fontFamily: T.mono, fontSize: 10,
                        color: T.teal, fontWeight: 600, alignSelf: "center" }}>Header: row {hIdx + 1}</span>
                    </div>

                    {/* ── Table (row picker + dropdowns + data) ── */}
                    <div style={{ overflowX: "auto" }}>
                    <div style={{ padding: "4px 14px", background: T.surface2,
                      borderBottom: "1px solid " + T.border,
                      display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ fontFamily: T.mono, fontSize:TYPE.data, color: T.muted,
                        letterSpacing: "0.07em" }}>
                        Click row № to set header · Click column title to highlight · Use dropdowns to assign
                      </span>
                    </div>
                    <table style={{ borderCollapse: "collapse", fontSize: 11 }}>
                      <thead>
                        <tr>
                          {/* Row-number column header (blank) */}
                          <th style={{ width: ROW_COL_W, minWidth: ROW_COL_W, padding: "6px 8px",
                            background: T.surface2, borderRight: "2px solid " + T.border,
                            borderBottom: "3px solid " + T.border, position: "sticky", left: 0, zIndex: 2 }} />
                          {visHdrs.map(h => {
                            const fk   = colToKey[h];
                            const fDef = fk ? fields.find(f => f.key === fk) : null;
                            const isHl = colHighlight === (sm.name + "|" + h);
                            const colId = "fp-col-" + (sm.name + "-" + h).replace(/[^a-zA-Z0-9]/g, "_");
                            return (
                              <th key={h} id={colId}
                                style={{ padding: 0, minWidth: 150, maxWidth: 240,
                                  borderRight: "1px solid " + T.border,
                                  borderBottom: "3px solid " + (isHl ? T.amber : fDef ? fDef.color : T.border),
                                  background: isHl ? T.amberBg : fDef ? fDef.bg : T.surface2,
                                  transition: "background 0.2s, border-color 0.2s",
                                  verticalAlign: "top" }}>
                                {/* Clickable column title — jumps+highlights */}
                                <button onClick={() => highlightCol(sm.name, h)}
                                  style={{ display: "block", width: "100%", textAlign: "left",
                                    padding: "6px 10px 4px", background: "transparent", border: "none",
                                    cursor: "pointer", borderBottom: "1px solid " + (fDef ? fDef.bd : T.border) }}>
                                  <span style={{ fontFamily: T.mono, fontSize: 10, fontWeight: 700,
                                    color: isHl ? T.amber : fDef ? fDef.color : T.text,
                                    display: "block", overflow: "hidden", textOverflow: "ellipsis",
                                    whiteSpace: "nowrap", maxWidth: 210 }} title={h}>{h}</span>
                                  {fDef && (
                                    <span style={{ fontFamily: T.mono, fontSize:TYPE.data, color: fDef.color,
                                      textTransform: "uppercase", letterSpacing: "0.06em" }}>{fDef.label}</span>
                                  )}
                                </button>
                                {/* Field assignment dropdown */}
                                <div style={{ padding: "4px 8px 6px" }}>
                                  <select value={fk || ""}
                                    onChange={e => {
                                      const newKey = e.target.value;
                                      setSheetMetas(prev => prev.map(s => {
                                        if (s.name !== sm.name) return s;
                                        const m = { ...s.mapping };
                                        Object.keys(m).forEach(k => { if (m[k] === h) m[k] = null; });
                                        if (newKey && m[newKey] && m[newKey] !== h) m[newKey] = null;
                                        if (newKey) m[newKey] = h;
                                        return { ...s, mapping: m };
                                      }));
                                    }}
                                    style={{ width: "100%", padding: "5px 6px", fontSize: 11, borderRadius: 4,
                                      minHeight: 30, cursor: "pointer",
                                      border: "1px solid " + (fDef ? fDef.bd : T.border),
                                      background: fDef ? fDef.bg : T.surface,
                                      color: fDef ? fDef.color : T.muted,
                                      fontWeight: fDef ? 600 : 400 }}>
                                    <option value="">— not assigned —</option>
                                    {fields.map(f => (
                                      <option key={f.key} value={f.key}>
                                        {f.label}{f.req ? " *" : ""}
                                        {sm.mapping[f.key] && sm.mapping[f.key] !== h ? " (→ " + sm.mapping[f.key] + ")" : ""}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {/* All raw preview rows — click any row № to set as header */}
                        {rawPrev.map((rawRow, ri) => {
                          const isH = ri === hIdx;
                          const isA = ri < hIdx;  // above header: greyed
                          const isB = ri > hIdx;  // below header: shown as plain raw
                          return (
                            <tr key={"raw-" + ri} style={{
                              background: isH ? T.tealBg : isA ? T.surface2 : ri % 2 === 0 ? T.surface : T.surface2,
                              borderBottom: "1px solid " + (isH ? T.tealBd : T.rowBd),
                              opacity: isA ? 0.45 : 1 }}>
                              {/* Row number — click to set this row as header */}
                              <td onClick={() => setHeaderRow(sm.name, ri)}
                                style={{ padding: "4px 8px", fontFamily: T.mono, fontSize:TYPE.data, fontWeight: 700,
                                  color: isH ? T.teal : T.faint, cursor: "pointer", userSelect: "none",
                                  background: isH ? T.tealBg : T.surface2, textAlign: "center",
                                  borderRight: "2px solid " + (isH ? T.tealBd : T.border),
                                  whiteSpace: "nowrap", position: "sticky", left: 0, zIndex: 1 }}>
                                {isH ? "▶ HDR" : ri + 1}
                              </td>
                              {isH || isA ? (
                                /* For header row and rows above — align to raw column positions */
                                visHdrs.map((h) => {
                                  const rawHdrRow = rawPrev[hIdx] || [];
                                  const pos = rawHdrRow.findIndex(v => String(v || "").trim() === h);
                                  const val = pos >= 0 ? String(rawRow[pos] == null ? "" : rawRow[pos]) : "";
                                  return (
                                    <td key={h} style={{ padding: "4px 10px", fontFamily: T.mono, fontSize: 10,
                                      fontWeight: isH ? 700 : 400,
                                      color: isH ? T.teal : val ? T.text : T.faint,
                                      borderRight: "1px solid " + T.rowBd, maxWidth: 200,
                                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                      title={val}>{val || (isH ? "" : <span style={{ opacity: 0.2 }}>·</span>)}</td>
                                  );
                                })
                              ) : (
                                /* Rows below header — show raw cell values by position */
                                visHdrs.map((h) => {
                                  const rawHdrRow = rawPrev[hIdx] || [];
                                  const pos = rawHdrRow.findIndex(v => String(v || "").trim() === h);
                                  const val = pos >= 0 ? String(rawRow[pos] == null ? "" : rawRow[pos]) : "";
                                  const fk   = colToKey[h];
                                  const fDef = fk ? fields.find(f => f.key === fk) : null;
                                  return (
                                    <td key={h} style={{ padding: "4px 10px", fontFamily: T.mono, fontSize: 10,
                                      color: fDef ? fDef.color : val ? T.muted : T.faint,
                                      background: fDef ? fDef.bg : undefined,
                                      borderRight: "1px solid " + T.rowBd, maxWidth: 200,
                                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                      title={val}>{val || <span style={{ opacity: 0.2 }}>·</span>}</td>
                                  );
                                })
                              )}
                            </tr>
                          );
                        })}

                      </tbody>
                    </table>
                    </div>
                  </div>
                );
              })()}

              {/* Missing required warning */}
              {reqFields.some(f => !sm.mapping[f.key]) && sm.include && (
                <div style={{ padding: "8px 16px", background: T.amberBg, borderTop: "1px solid " + T.amberBd }}>
                  <span style={{ fontSize: 11, color: T.amber }}>
                    ⚠ Missing: {reqFields.filter(f => !sm.mapping[f.key]).map(f => f.label).join(", ")}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {sheetMetas.length === 0 && (
          <div style={{ padding: "2rem", textAlign: "center", background: T.surface, borderRadius: 8, border: "1px solid " + T.border, color: T.muted }}>
            No sheets detected.
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // STEP 3 — RESULTS (uses displayResult = base + overrides)
  // ════════════════════════════════════════════════════════════════════════════
  if (!displayResult || !displayResult.success) {
    return (
      <div style={{ padding: "1.5rem" }}>
        {displayResult && !displayResult.success && (
          <div style={{ padding: "1rem", background: T.redBg, border: "1px solid " + T.redBd, borderRadius: 8, marginBottom: "1rem" }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: T.red, margin: 0 }}>❌ {displayResult.fatalError}</p>
          </div>
        )}
        <label style={{ padding: "7px 16px", borderRadius: 6, background: T.teal, color: "#fff", fontSize: 12, fontWeight: 500, cursor: "pointer", display: "inline-block" }}>
          Upload file<input type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: "none" }} />
        </label>
      </div>
    );
  }

  const allRows   = displayResult.allRows   || [];
  const mtoRows   = displayResult.mtoRows   || [];
  const melRows   = displayResult.melRows   || [];
  const errList   = displayResult.errors    || [];
  // Compute unknown COR codes directly from raw result (never from derived displayResult)
  // This ensures the remap panel is always in sync with actual data
  const unkCors = [...new Set(
    ((result && result.allRows) || [])
      .filter(r => r.status === "ERROR" && Array.isArray(r.errors) && r.errors.some(e => e.notFound))
      .map(r => r.cor)
  )].filter(Boolean);
  const validRows = allRows.filter(r => r.status === "VALID");
  const errCount  = errList.length;
  const isOk      = displayResult.status === "success";
  const overrideCount = Object.keys(corOverrides).length;
  const flippedCount  = fpN(displayResult.flippedWeights);

  const byCat = {};
  validRows.forEach(r => { const k = r.category || "Unknown"; byCat[k] = (byCat[k] || 0) + (r.emissionTco2e || 0); });
  const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const byMHC = {};
  validRows.filter(r => r.mhc).forEach(r => { byMHC[r.mhc] = (byMHC[r.mhc] || 0) + (r.emissionTco2e || 0); });
  const mhcRows = Object.entries(byMHC).sort((a, b) => b[1] - a[1]);

  let dRows = allRows;
  if (dFilter === "MTO")      dRows = allRows.filter(r => r.source === "MTO");
  else if (dFilter === "MEL") dRows = allRows.filter(r => r.source === "MEL");
  else if (dFilter === "VALID")  dRows = allRows.filter(r => r.status === "VALID");
  else if (dFilter === "ERROR")  dRows = allRows.filter(r => r.status === "ERROR");
  else if (dFilter === "NEGATIVE") dRows = allRows.filter(r => r.weightFlipped);
  if (dSearch) { const q = dSearch.toLowerCase(); dRows = dRows.filter(r => (r.desc || "").toLowerCase().includes(q) || (r.cor || "").toLowerCase().includes(q)); }

  // What "Add to dashboard" would append — one itemised entry per source present in
  // this result — and what is already on the dashboard. Built only while the panel
  // is open (grouping is a pass over every row).
  const onDash      = fpEntriesOf(project);
  const onDashSum   = fpSummaryFromEntries(onDash);
  // After a reload the row-level results are gone but the per-source totals were
  // persisted, so fall back to one "All categories" line per source (totals only).
  const addSources  = !addOpen ? [] : ["MTO", "MEL"].map(src => {
    if (hasRows) {
      const rows = validRows.filter(r => r.source === src);
      return { src, rows: rows.length, lines: fpLinesFromRows(rows),
               tco2e: rows.reduce((s, r) => s + fpN(r.emissionTco2e), 0),
               errors: allRows.filter(r => r.source === src && r.status === "ERROR").length };
    }
    const t = fpN(displayResult[src === "MTO" ? "mtoTotal" : "melTotal"]);
    return { src, rows: 0, totalsOnly: true, errors: 0, tco2e: t,
             lines: t !== 0 ? [{ category: "All categories", mhc: "", tco2e: Number(t.toFixed(6)), note: "" }] : [] };
  }).filter(s => s.lines.length > 0);
  // A source whose rows ALL failed validation isn't listed — say so instead of
  // letting the user think it was added.
  const failedOnly  = !addOpen || !hasRows ? [] : ["MTO", "MEL"].map(src => ({ src,
    errors: allRows.filter(r => r.source === src && r.status === "ERROR").length,
    valid:  validRows.filter(r => r.source === src).length })).filter(x => x.errors > 0 && x.valid === 0);
  const nSel      = addSources.filter(s => addSel[s.src] !== false).length;
  const replacing = addSources.filter(s => addSel[s.src] !== false && addMode[s.src] === "replace" && dupIn(onDash, s.src));
  const entTot    = e => e.lines.reduce((a, l) => a + fpN(l.tco2e), 0);
  const addLabelTxt = armedAdd === "add" && replacing.length
    ? "Replace " + replacing.map(s => s.src).join(" + ") + "? Click again to confirm"
    : replacing.length ? "Add " + (nSel - replacing.length) + " · Replace " + replacing.length
    : "Add " + nSel + " entr" + (nSel !== 1 ? "ies" : "y") + " to dashboard";

  return (
    <div style={{ padding: "1.25rem", background: T.bg }}>
      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: T.teal }}>Environmental Budget</h2>
          <p style={{ margin: 0, fontSize: 11, color: T.muted }}>
            {fileName}
            {onDash.length > 0 && <>
              {" · "}
              {(() => {
                const txt = "On dashboard: " + onDash.length + " entr" + (onDash.length !== 1 ? "ies" : "y") + " · " + fpFmt(onDashSum.combined) + " tCO₂e (MTO " +
                  fpFmt(onDashSum.mtoTotal) + " · MEL " + fpFmt(onDashSum.melTotal) + (onDashSum.manualTotal ? " · Manual " + fpFmt(onDashSum.manualTotal) : "") + ")";
                return onOpenDashboard
                  ? <button className="hit" onClick={onOpenDashboard}
                      style={{ background:"transparent", border:"none", padding:0, color:T.teal, cursor:"pointer", fontSize:11, fontFamily:T.sans, textDecoration:"underline" }}>
                      {txt} →
                    </button>
                  : <span>{txt}</span>;
              })()}
            </>}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setStep("mapping")} style={{ ...btnSm(false), padding: "6px 14px", minHeight: 32 }}>
            ← Edit mapping
          </button>
          <button onClick={exportXLSX} style={{ ...btnSm(false), padding: "6px 14px", minHeight: 32, color: T.teal, borderColor: T.tealBd }}>
            ↓ Download Excel
          </button>
          <button onClick={openAdd} aria-expanded={addOpen}
            style={{ padding: "6px 14px", borderRadius: 6, minHeight: 32, fontFamily: T.sans,
              border: "1px solid " + T.greenBd, background: T.greenBg, color: T.green,
              fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            📌 Add to dashboard
          </button>
          <label style={{ padding: "6px 14px", borderRadius: 6, background: T.teal, color: "#fff", fontSize: 12,
            fontWeight: 500, cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 32, boxSizing: "border-box" }}>
            Upload new<input type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: "none" }} />
          </label>
        </div>

      </div>

      {/* ── Add to dashboard — additive, source-labelled ── */}
      {addOpen && (
        <div role="region" aria-label="Add to dashboard"
          style={{ marginBottom: "1rem", padding: "14px 16px", borderRadius: 8, border: "1px solid " + T.greenBd, background: T.surface }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: T.text }}>Add to dashboard</span>
            <button className="hit" onClick={closeAdd} aria-label="Close"
              style={{ marginLeft: "auto", fontSize: 16, lineHeight: 1, padding: "2px 8px", border: "none", background: "transparent", color: T.muted, cursor: "pointer" }}>×</button>
          </div>
          <p style={{ margin: "0 0 10px", fontSize: 11, color: T.muted, lineHeight: 1.55 }}>
            Adds itemised lines — COR category × NP / RP (New Permanently / Removal of Permanent items) — to this project's Dashboard budget,
            each entry labelled MTO or MEL. Nothing already on the dashboard is overwritten, and every line stays editable there.
            Entries are snapshots of this result as it is now: re-calculating later won't change them.
          </p>
          {!hasRows && (
            <p style={{ margin: "0 0 10px", fontSize: 11, color: T.amber, lineHeight: 1.5 }}>
              Row-level detail isn't kept after a reload, so only each source's totals can be added (one "All categories" line each).
              Re-upload the workbook for the category × NP/RP breakdown.
            </p>
          )}
          {addSources.length === 0 && (
            <p style={{ margin: "0 0 10px", fontSize: 11, color: T.amber }}>No valid MTO or MEL rows to add yet.</p>
          )}
          {failedOnly.map(x => (
            <p key={x.src} style={{ margin: "0 0 10px", fontSize: 11, color: T.amber }}>
              {x.src}: all {x.errors} row{x.errors !== 1 ? "s" : ""} have errors — nothing to add until they are fixed.
            </p>
          ))}
          {addSources.map(s => {
            const on  = addSel[s.src] !== false;
            const dup = on ? dupIn(onDash, s.src) : null;
            const t   = fpTone(s.src);
            const np  = s.lines.filter(l => l.mhc === "NP").reduce((a, l) => a + fpN(l.tco2e), 0);
            const rp  = s.lines.filter(l => l.mhc === "RP").reduce((a, l) => a + fpN(l.tco2e), 0);
            return (
              <div key={s.src} style={{ padding: "9px 0", borderTop: "1px solid " + T.rowBd }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <label className="hit" style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" checked={on} aria-label={"Include " + s.src}
                      onChange={e => { const v = e.target.checked; setAddSel(p => ({ ...p, [s.src]: v })); armAdd(null); }}
                      style={{ width: 16, height: 16, accentColor: T.teal, margin: 0 }} />
                    <span style={{ fontFamily: T.mono, fontSize: TYPE.data, fontWeight: 700, padding: "2px 7px", borderRadius: 3,
                      background: t.bg, color: t.c, border: "1px solid " + t.bd, letterSpacing: "0.05em" }}>{s.src}</span>
                  </label>
                  <input value={addLabel[s.src] ?? defaultLabel(onDash, s.src)} aria-label={s.src + " entry label"} placeholder="Entry label"
                    onChange={e => { const v = e.target.value; setAddLabel(p => ({ ...p, [s.src]: v })); }}
                    style={{ flex: 1, minWidth: 180, boxSizing: "border-box", fontSize: 12, padding: "5px 8px", borderRadius: 5,
                      border: "1px solid " + T.border, background: T.surface, color: T.text, fontFamily: T.sans }} />
                  <span style={{ fontFamily: T.mono, fontSize: 11, color: t.c }}>
                    {s.totalsOnly ? "totals only" : s.lines.length + " line" + (s.lines.length !== 1 ? "s" : "") + " · " + s.rows + " row" + (s.rows !== 1 ? "s" : "")} · {fpFmt(s.tco2e)} tCO₂e
                  </span>
                  {!s.totalsOnly && <span style={{ fontFamily: T.mono, fontSize: TYPE.data, color: T.muted }} title="NP — New Permanently · RP — Removal of Permanent items">
                    NP {fpFmt(np)} · RP {fpFmt(rp)}
                  </span>}
                </div>
                {s.errors > 0 && (
                  <p style={{ margin: "6px 0 0 26px", fontSize: 11, color: T.amber }}>
                    {s.errors} {s.src} row{s.errors !== 1 ? "s" : ""} with errors {s.errors !== 1 ? "are" : "is"} left out until fixed.
                  </p>
                )}
                {dup && (
                  <div style={{ margin: "6px 0 0 26px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11, color: T.amber }}>
                    <span>
                      {dup.legacy
                        ? "An earlier " + s.src + " summary (" + fpFmt(entTot(dup)) + " tCO₂e) is already on the dashboard"
                        : "An " + s.src + " entry from this file (" + fpFmt(entTot(dup)) + " tCO₂e" + (dup.addedAt ? ", added " + new Date(dup.addedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "") + ") is already on the dashboard"}
                      {" — this result is " + fpFmt(s.tco2e) + " tCO₂e. Adding a separate entry counts it twice in the total."}
                    </span>
                    <select value={addMode[s.src] || "add"} aria-label={"If " + s.src + " already added"}
                      onChange={e => { const v = e.target.value; setAddMode(p => ({ ...p, [s.src]: v })); armAdd(null); }}
                      style={{ fontSize: 11, padding: "3px 6px", borderRadius: 4, border: "1px solid " + T.border, background: T.surface, color: T.text, fontFamily: T.sans }}>
                      <option value="add">Add as a separate entry</option>
                      <option value="replace">Replace the earlier entry (discards its edits)</option>
                    </select>
                  </div>
                )}
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 6, paddingTop: 10, borderTop: "1px solid " + T.rowBd }}>
            <button onClick={closeAdd} style={{ ...btnSm(false), padding: "6px 14px", minHeight: 32 }}>Cancel</button>
            <button disabled={nSel === 0}
              onClick={() => { if (replacing.length && armedAdd !== "add") { armAdd("add"); return; } armAdd(null); confirmAdd(addSources); }}
              style={{ padding: "6px 14px", borderRadius: 6, minHeight: 32, fontFamily: T.sans, fontSize: 12, fontWeight: 600,
                border: "1px solid " + (armedAdd === "add" ? T.redBd : T.greenBd), background: armedAdd === "add" ? T.redBg : T.greenBg,
                color: armedAdd === "add" ? T.red : T.green,
                cursor: nSel === 0 ? "not-allowed" : "pointer", opacity: nSel === 0 ? 0.45 : 1 }}>
              {nSel === 0 ? "Nothing to add" : addLabelTxt}
            </button>
          </div>
        </div>
      )}
      {/* ── Status ── */}
      <div style={{ padding: "9px 14px", borderRadius: 7, marginBottom: "1rem",
        background: isOk ? T.greenBg : T.amberBg, border: "1px solid " + (isOk ? T.greenBd : T.amberBd),
        display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 15 }}>{isOk ? "✅" : "⚠️"}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: isOk ? T.green : T.amber }}>
          {isOk ? "Calculation completed successfully"
            : "Completed with " + errCount + " error" + (errCount !== 1 ? "s" : "") + " — affected rows excluded from totals"}
        </span>
        {overrideCount > 0 && (
          <span style={{ fontSize: 11, padding: "2px 10px", borderRadius: 10, background: T.purpleBg, color: T.purple, border: "1px solid " + T.purpleBd }}>
            {overrideCount} COR override{overrideCount !== 1 ? "s" : ""} applied
          </span>
        )}
        {flippedCount > 0 && (() => {
          const label = flippedCount + " negative RP weight" + (flippedCount !== 1 ? "s" : "") + " converted to positive";
          const chip = { fontSize: 11, padding: "2px 10px", borderRadius: 10, background: T.blueBg, color: T.blue, border: "1px solid " + T.blueBd, fontFamily: T.sans };
          return hasRows
            ? <button type="button" className="hit" onClick={() => { setView("detail"); setDFilter("NEGATIVE"); setDSearch(""); }} style={{ ...chip, cursor: "pointer" }}>{label}</button>
            : <span style={chip}>{label}</span>;
        })()}
        <span style={{ fontFamily: T.mono, fontSize: 10, color: T.faint, marginLeft: "auto" }}>
          {(displayResult.sheets || []).map(s => s.name + " (" + s.type + ")").join(" · ")}
        </span>
      </div>

      {/* ── View tabs ── */}
      <SubTabs style={{ marginBottom:"1.25rem" }} active={view} onChange={setView}
        tabs={[
          { id:"summary", label:"Summary" },
          { id:"detail",  label:"Detail (" + allRows.length + ")" },
          { id:"errors",  label:"Errors" + (errCount > 0 ? " (" + errCount + ")" : ""), warn: errCount > 0 },
        ]}/>

      {/* ════ SUMMARY ════ */}
      {view === "summary" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: "1.25rem" }}>
            {[
              { label: "MTO Footprint",  val: displayResult.mtoTotal, cnt: mtoRows.filter(r => r.status === "VALID").length, c: T.teal,     bg: T.tealBg,   bd: T.tealBd },
              { label: "MEL Footprint",  val: displayResult.melTotal, cnt: melRows.filter(r => r.status === "VALID").length, c: T.blue,     bg: T.blueBg,   bd: T.blueBd },
              { label: "Combined Total", val: displayResult.combined, cnt: validRows.length,                                  c: T.tealDark, bg: T.tealBg,   bd: T.tealBd },
            ].map(card => (
              <div key={card.label} style={{ background: card.bg, border: "1px solid " + card.bd, borderRadius: 8, padding: "16px 18px" }}>
                <p style={{ fontFamily: T.mono, fontSize:TYPE.data, color: card.c, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.08em" }}>{card.label}</p>
                <p style={{ fontFamily: T.mono, fontSize: 22, fontWeight: 700, color: card.c, margin: "0 0 3px", lineHeight: 1 }}>
                  {Number(card.val) >= 1 ? Number(card.val).toFixed(3) : (Number(card.val) * 1000).toFixed(2)}
                </p>
                <p style={{ fontFamily: T.mono, fontSize: 10, color: card.c, margin: 0, opacity: 0.7 }}>
                  {Number(card.val) >= 1 ? "tCO₂e" : "kgCO₂e"} · {card.cnt} row{card.cnt !== 1 ? "s" : ""}
                </p>
              </div>
            ))}
          </div>
          {catRows.length > 0 && (() => {
            // Pre-calc NP and RP totals per category
            const catNP = {}, catRP = {};
            validRows.filter(r => r.mhc === "NP").forEach(r => { const k = r.category||"Unknown"; catNP[k] = (catNP[k]||0) + (r.emissionTco2e||0); });
            validRows.filter(r => r.mhc === "RP").forEach(r => { const k = r.category||"Unknown"; catRP[k] = (catRP[k]||0) + (r.emissionTco2e||0); });
            const npTotal = validRows.filter(r=>r.mhc==="NP").reduce((s,r)=>s+(r.emissionTco2e||0),0);
            const rpTotal = validRows.filter(r=>r.mhc==="RP").reduce((s,r)=>s+(r.emissionTco2e||0),0);
            return (
              <div style={{ background: T.surface, border: "1px solid " + T.border, borderRadius: 8, padding: "14px 16px", marginBottom: "1rem" }}>
                {/* NP / RP totals header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                  <p style={{ fontFamily: T.mono, fontSize:TYPE.data, fontWeight: 600, color: T.muted, textTransform: "uppercase", letterSpacing: "0.1em", margin: 0, flex: 1 }}>By COR Category</p>
                  <span style={{ fontSize: 10, padding: "2px 10px", borderRadius: 10, background: T.tealBg, color: T.teal, border: "1px solid " + T.tealBd, fontFamily: T.mono }}>NP {fmt(npTotal)}</span>
                  <span style={{ fontSize: 10, padding: "2px 10px", borderRadius: 10, background: T.blueBg, color: T.blue, border: "1px solid " + T.blueBd, fontFamily: T.mono }}>RP {fmt(rpTotal)}</span>
                </div>
                {catRows.map(([cat, val]) => {
                  const c   = catC(cat);
                  const np  = catNP[cat] || 0;
                  const rp  = catRP[cat] || 0;
                  const tot = np + rp;
                  const pct = displayResult.combined > 0 ? Math.min(100, (tot / displayResult.combined) * 100) : 0;
                  const npPct = tot > 0 ? (np / tot) * 100 : 0;
                  const rpPct = tot > 0 ? (rp / tot) * 100 : 0;
                  return (
                    <div key={cat} style={{ marginBottom: 11 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3, alignItems: "center" }}>
                        <span style={{ fontSize: 11, fontWeight: 500, padding: "2px 10px", borderRadius: 3, background: c.bg, color: c.c, border: "1px solid " + c.bd }}>{cat}</span>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          {np > 0 && <span style={{ fontFamily: T.mono, fontSize: 10, color: T.teal }}>NP {fmt(np)}</span>}
                          {rp > 0 && <span style={{ fontFamily: T.mono, fontSize: 10, color: T.blue }}>RP {fmt(rp)}</span>}
                          <span style={{ fontFamily: T.mono, fontSize: 11, fontWeight: 700, color: T.text }}>{fmt(tot)}</span>
                        </div>
                      </div>
                      {/* Stacked bar: NP (teal) + RP (blue) */}
                      <div style={{ height: 7, borderRadius: 3, background: T.border, overflow: "hidden", display: "flex" }}>
                        <div style={{ width: (pct * npPct / 100) + "%", background: T.teal, transition: "width 0.4s" }} />
                        <div style={{ width: (pct * rpPct / 100) + "%", background: T.blue, transition: "width 0.4s" }} />
                      </div>
                    </div>
                  );
                })}
                {/* Legend */}
                <div style={{ display: "flex", gap: 14, marginTop: 10, paddingTop: 8, borderTop: "1px solid " + T.border }}>
                  <span style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 5, color: T.muted }}>
                    <span style={{ width: 12, height: 7, borderRadius: 2, background: T.teal, display: "inline-block" }} />NP — New Permanently
                  </span>
                  <span style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 5, color: T.muted }}>
                    <span style={{ width: 12, height: 7, borderRadius: 2, background: T.blue, display: "inline-block" }} />RP — Removal of Permanent items
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ════ DETAIL ════ */}
      {view === "detail" && (
        <div>
          <div style={{ display: "flex", gap: 8, marginBottom: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <input value={dSearch} onChange={e => setDSearch(e.target.value)} placeholder="Search description or COR…"
              style={{ padding: "6px 12px", fontSize: 12, border: "1px solid " + T.border, borderRadius: 6,
                background: T.surface, color: T.text, width: 220, height: 32, boxSizing: "border-box" }} />
            <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
              {["ALL", "MTO", "MEL", "VALID", "ERROR", ...(flippedCount > 0 || dFilter === "NEGATIVE" ? ["NEGATIVE"] : [])].map(f => (
                <button key={f} onClick={() => setDFilter(f)} style={{ ...btnSm(dFilter === f, T.teal, T.tealBg, T.tealBd), minHeight: 32, minWidth: 50 }}>{f}</button>
              ))}
            </div>
            <span style={{ fontFamily: T.mono, fontSize: 10, color: T.faint, marginLeft: "auto" }}>{dRows.length} rows</span>
          </div>
          <div style={{ overflowX: "auto", borderRadius: 8, border: "1px solid " + T.border }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ background: T.surface2 }}>
                  {["Src","Sheet","Row","Description","COR","Category","MHC","Weight kg","EF","tCO₂e","Status"].map(h => (
                    <th key={h} style={{ padding: "8px 10px", textAlign: "left", fontFamily: T.mono, fontSize:TYPE.data,
                      fontWeight: 600, color: T.muted, borderBottom: "1px solid " + T.border,
                      whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dRows.map((r, i) => {
                  const c = catC(r.category);
                  return (
                    <tr key={i} style={{ borderBottom: "1px solid " + T.rowBd,
                      background: r._overridden ? T.purpleBg : r.status === "ERROR" ? T.redBg : undefined }}>
                      <td style={{ padding: "6px 10px" }}>
                        <span style={{ fontFamily: T.mono, fontSize:TYPE.data, padding: "2px 6px", borderRadius: 3,
                          background: r.source === "MTO" ? T.tealBg : T.blueBg,
                          color: r.source === "MTO" ? T.teal : T.blue }}>{r.source}</span>
                      </td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, color: T.faint, whiteSpace: "nowrap" }}>{r.sheet}</td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, color: T.faint }}>{r.rowNum}</td>
                      <td style={{ padding: "6px 10px", maxWidth: 170, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500, color: T.text }} title={r.desc}>
                        {r._overridden && <span style={{ fontSize:TYPE.data, marginRight: 4, color: T.purple, fontFamily: T.mono }}>OVR</span>}
                        {r.desc || "—"}
                      </td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, color: r.status === "ERROR" ? T.red : T.text }}>{r.cor || "—"}</td>
                      <td style={{ padding: "6px 10px" }}>{r.category ? <span style={{ fontSize:TYPE.data, padding: "2px 6px", borderRadius: 3, background: c.bg, color: c.c, border: "1px solid " + c.bd }}>{r.category}</span> : <span style={{ color: T.faint }}>—</span>}</td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, color: T.muted }}>{r.mhc || "—"}</td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, textAlign: "right" }}>
                        {r.weight != null ? Number(r.weight).toLocaleString("nb-NO", { maximumFractionDigits: 1 }) : "—"}
                        {r.weightFlipped && r.weight != null && (
                          <div style={{ fontSize: TYPE.data, color: T.blue, whiteSpace: "nowrap" }}>
                            from {(-Number(r.weight)).toLocaleString("nb-NO", { maximumFractionDigits: 1 })}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 10, textAlign: "right", color: T.muted }}>{r.emissionFactor != null ? r.emissionFactor : "—"}</td>
                      <td style={{ padding: "6px 10px", fontFamily: T.mono, fontSize: 11, fontWeight: r.emissionTco2e ? 600 : 400, color: r.emissionTco2e ? T.teal : T.faint, textAlign: "right" }}>
                        {r.emissionTco2e != null ? Number(r.emissionTco2e).toFixed(4) : "—"}
                      </td>
                      <td style={{ padding: "6px 10px" }}>
                        <span style={{ fontFamily: T.mono, fontSize:TYPE.data, padding: "2px 7px", borderRadius: 3, fontWeight: 500,
                          background: r.status === "VALID" ? T.greenBg : T.redBg,
                          color: r.status === "VALID" ? T.green : T.red,
                          border: "1px solid " + (r.status === "VALID" ? T.greenBd : T.redBd) }}>{r.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ════ ERRORS ════ */}
      {/* Fixed undo/redo overlay — visible whenever results are shown */}
      {step === "result" && (
        <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 200,
          display: "flex", alignItems: "center", gap: 0,
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)", borderRadius: 8, overflow: "hidden" }}>
          {/* Toast — grows leftward */}
          {toast && (
            <div role="status" aria-live="polite"
              style={{ padding: "8px 14px", background: T.tealBg, border: "1px solid " + T.tealBd,
              borderRight: "none", fontSize: 12, fontWeight: 600, color: T.teal,
              fontFamily: T.mono, whiteSpace: "nowrap", borderRadius: "8px 0 0 8px" }}>
              {toast}
            </div>
          )}
          {/* Reset button — only when overrides exist */}
          {Object.keys(corOverrides).length > 0 && !toast && (
            <div style={{ padding: "8px 12px", background: T.redBg, border: "1px solid " + T.redBd,
              borderRight: "none", fontSize: 11, fontWeight: 600, color: T.red,
              fontFamily: T.sans, cursor: "pointer", whiteSpace: "nowrap",
              borderRadius: toast ? 0 : "8px 0 0 8px" }}
              onClick={resetAllOverrides}>
              Reset ({Object.keys(corOverrides).length})
            </div>
          )}
          {/* Undo */}
          <button onClick={doUndo} disabled={historyIdx <= 0}
            title="Undo (Ctrl+Z)"
            style={{ padding: "10px 14px", border: "1px solid " + T.border, borderRight: "none",
              background: historyIdx > 0 ? T.surface : T.surface2,
              color: historyIdx > 0 ? T.text : T.faint,
              fontSize: 16, cursor: historyIdx > 0 ? "pointer" : "not-allowed",
              fontFamily: T.sans, borderRadius: 0, margin: 0 }}>
            ↩
          </button>
          {/* Redo */}
          <button onClick={doRedo} disabled={historyIdx >= overrideHistory.length - 1}
            title="Redo (Ctrl+Shift+Z)"
            style={{ padding: "10px 14px", border: "1px solid " + T.border,
              background: historyIdx < overrideHistory.length - 1 ? T.surface : T.surface2,
              color: historyIdx < overrideHistory.length - 1 ? T.text : T.faint,
              fontSize: 16, cursor: historyIdx < overrideHistory.length - 1 ? "pointer" : "not-allowed",
              fontFamily: T.sans, borderRadius: "0 8px 8px 0", margin: 0 }}>
            ↪
          </button>
        </div>
      )}

      {/* ════ ERRORS ════ */}
      {view === "errors" && (
        <div>
          {/* COR datalist kept for possible future use */}
          <datalist id="fp-cor-datalist">
            {COR_LOOKUP.map(c => (
              <option key={c.code} value={c.code}>{c.code} — {c.cat}: {c.desc} (EF={c.ef})</option>
            ))}
          </datalist>

          {errCount === 0 ? (
            <div style={{ padding: "2rem", textAlign: "center", background: T.greenBg, border: "1px solid " + T.greenBd, borderRadius: 8, color: T.green, fontSize: 13 }}>
              ✅ No validation errors.
            </div>
          ) : (
            <div>
              {/* ── COR Code Remap Panel ── */}
              {unkCors.length > 0 && (
                <div style={{ marginBottom: "1.25rem", background: T.surface, borderRadius: 8, border: "1px solid " + T.border, overflow: "hidden" }}>
                  <div style={{ padding: "10px 16px", background: T.surface2, borderBottom: "1px solid " + T.border, display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontFamily: T.mono, fontSize: 12, fontWeight: 700, color: T.text }}>Remap COR codes</span>
                    <span style={{ fontSize: 11, color: T.muted }}>Pick a replacement for each unknown code — applies to all rows sharing it and updates totals instantly</span>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: T.surface2 }}>
                        {["Unknown code", "Rows / Samples", "Best-fit suggestions", "Replace with", "Action"].map(h => (
                          <th key={h} style={{ padding: "7px 14px", textAlign: "left", fontFamily: T.mono, fontSize:TYPE.data,
                            fontWeight: 600, color: T.muted, borderBottom: "1px solid " + T.border,
                            textTransform: "uppercase", letterSpacing: "0.07em" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {unkCors.map(code => {
                        // Use result.allRows (ground truth) + corOverrides directly
                        const baseRows   = ((result && result.allRows) || []).filter(r => r.cor === code);
                        const pending    = baseRows.filter(r => !corOverrides[r.sheet + "|" + r.rowNum]);
                        const done       = baseRows.filter(r =>  !!corOverrides[r.sheet + "|" + r.rowNum]);
                        const sel        = remapSelections[code] || "";
                        const selEntry   = sel ? COR_MAP[sel] : null;
                        const allDone    = pending.length === 0 && done.length > 0;
                        const grouped    = COR_LOOKUP.reduce((acc, c) => { (acc[c.cat] = acc[c.cat] || []).push(c); return acc; }, {});
                        const allSamples = [...new Set(baseRows.map(r => r.desc).filter(Boolean))].slice(0, 6);
                        const localSugs  = suggestCOR(code, allSamples);
                        return (
                          <tr key={code} style={{ borderBottom: "1px solid " + T.rowBd, background: allDone ? T.greenBg : undefined, verticalAlign: "top" }}>
                            <td style={{ padding: "12px 14px" }}>
                              <span style={{ fontFamily: T.mono, fontSize: 13, fontWeight: 700, color: allDone ? T.green : T.red }}>{code}</span>
                              {allDone && <div style={{ fontSize: 10, color: T.green, marginTop: 2 }}>✓ remapped</div>}
                            </td>
                            <td style={{ padding: "12px 14px", minWidth: 160 }}>
                              {pending.length > 0 && <div style={{ color: T.red, fontFamily: T.mono, fontSize: 11, marginBottom: 6 }}>{pending.length} pending</div>}
                              {done.length > 0 && <div style={{ color: T.green, fontFamily: T.mono, fontSize: 11, marginBottom: 6 }}>{done.length} done</div>}
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                {allSamples.map((d, i) => (
                                  <span key={i} style={{ fontSize: 10, color: T.muted, fontStyle: "italic",
                                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 200 }}
                                    title={d}>· {d}</span>
                                ))}
                              </div>
                            </td>
                            <td style={{ padding: "12px 14px", minWidth: 260 }}>
                              {localSugs.length === 0 && <span style={{ color: T.faint }}>—</span>}
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                {localSugs.map((s, si) => {
                                  const sc = catC(s.category);
                                  const isSelected = sel === s.code;
                                  return (
                                    <button key={si} onClick={() => setRemapSelections(p => ({ ...p, [code]: s.code }))}
                                      style={{ textAlign: "left", padding: "6px 10px", borderRadius: 6, cursor: "pointer",
                                        border: "2px solid " + (isSelected ? sc.c : sc.bd),
                                        background: isSelected ? sc.bg : T.surface,
                                        transition: "all 0.1s" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                        <span style={{ fontFamily: T.mono, fontSize: 11, fontWeight: 700, color: sc.c }}>{s.code}</span>
                                        <span style={{ fontSize:TYPE.data, padding: "1px 6px", borderRadius: 3, background: sc.bg, color: sc.c, border: "1px solid " + sc.bd }}>{s.category}</span>
                                        <span style={{ fontFamily: T.mono, fontSize: 10, color: sc.c, marginLeft: "auto" }}>EF={s.ef}</span>
                                      </div>
                                      <div style={{ fontSize: 10, color: T.text, marginTop: 2 }}>{s.description}</div>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td style={{ padding: "8px 14px", minWidth: 260 }}>
                              <select value={sel}
                                onChange={e => setRemapSelections(p => ({ ...p, [code]: e.target.value }))}
                                style={{ width: "100%", padding: "6px 8px", fontSize: 11, borderRadius: 5, minHeight: 32,
                                  border: "1px solid " + (selEntry ? T.tealBd : T.border),
                                  background: selEntry ? T.tealBg : T.surface,
                                  color: selEntry ? T.teal : T.text, cursor: "pointer" }}>
                                <option value="">— choose replacement —</option>
                                {Object.entries(grouped).sort(([a],[b]) => a.localeCompare(b)).map(([cat, items]) => (
                                  <optgroup key={cat} label={cat}>
                                    {items.map(c => (
                                      <option key={c.code} value={c.code}>{c.code} — {c.desc} (EF={c.ef})</option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                              {selEntry && (
                                <div style={{ marginTop: 4, fontSize: 10, color: T.teal }}>
                                  {selEntry.cat} · {selEntry.desc} · EF = {selEntry.ef} kg CO₂e / kg
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                <button disabled={!sel || pending.length === 0}
                                  onClick={() => applyRemap(code, sel)}
                                  style={{ padding: "6px 14px", borderRadius: 6, border: "none", minHeight: 32,
                                    background: sel && pending.length > 0 ? T.teal : T.border,
                                    color: sel && pending.length > 0 ? "#fff" : T.muted,
                                    fontSize: 11, fontWeight: 600,
                                    cursor: sel && pending.length > 0 ? "pointer" : "not-allowed" }}>
                                  Apply to {pending.length} row{pending.length !== 1 ? "s" : ""}
                                </button>
                                {done.length > 0 && (
                                  <button onClick={() => {
                                    const upd = { ...corOverrides };
                                    (result && result.allRows || []).filter(r => r.cor === code)
                                      .forEach(r => { delete upd[r.sheet + "|" + r.rowNum]; });
                                    setRemapSelections(p => { const n = {...p}; delete n[code]; return n; });
                                    commitOverrides(upd, "Overrides cleared for " + code);
                                  }}
                                    style={{ padding: "4px 10px", borderRadius: 5, border: "1px solid " + T.redBd,
                                      background: "transparent", color: T.red, fontSize: 10, cursor: "pointer" }}>
                                    Clear overrides
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ── Other row errors (weight, handling code) ── */}
              {errList.filter(e => (e.errs || []).some(er => er.col !== "COR Code")).length > 0 && (
                <div style={{ background: T.surface, borderRadius: 8, border: "1px solid " + T.border, overflow: "hidden" }}>
                  <div style={{ padding: "9px 14px", background: T.redBg, borderBottom: "1px solid " + T.redBd, display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: T.red }}>Other row errors</span>
                    <span style={{ fontFamily: T.mono, fontSize: 10, color: T.red, opacity: 0.7 }}>
                      {errList.filter(e => (e.errs || []).some(er => er.col !== "COR Code")).length} rows
                    </span>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                    <thead>
                      <tr style={{ background: T.surface2 }}>
                        {["Sheet", "Row", "Description", "Error"].map(h => (
                          <th key={h} style={{ padding: "7px 12px", textAlign: "left", fontFamily: T.mono, fontSize:TYPE.data,
                            fontWeight: 600, color: T.muted, borderBottom: "1px solid " + T.border,
                            textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {errList.filter(e => (e.errs || []).some(er => er.col !== "COR Code")).map((e, i) => (
                        <tr key={i} style={{ borderBottom: "1px solid " + T.rowBd }}>
                          <td style={{ padding: "7px 12px", fontFamily: T.mono, fontSize: 10, color: T.faint }}>{e.sheet}</td>
                          <td style={{ padding: "7px 12px", fontFamily: T.mono, fontSize: 10, color: T.faint }}>{e.row}</td>
                          <td style={{ padding: "7px 12px", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.text }}>{e.desc || "—"}</td>
                          <td style={{ padding: "7px 12px" }}>
                            {(e.errs || []).filter(er => er.col !== "COR Code").map((er, j) => (
                              <div key={j} style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
                                <span style={{ fontFamily: T.mono, fontSize:TYPE.data, color: T.red, padding: "1px 5px", borderRadius: 3, background: T.redBg }}>{er.col}</span>
                                <span style={{ fontSize: 11, color: T.muted }}>{er.msg}</span>
                              </div>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Root App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [loaded,   setLoaded]   = useState(false);
  const [isDark,   setIsDark]   = useState(false);
  const [zoom,    setZoom]    = useState(() => parseFloat(localStorage.getItem("env-zoom")||"1"));
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [showLegalRefs, setShowLegalRefs] = useState(false);  // global, editable — Portfolio-level, not tied to a project
  const [saveError, setSaveError] = useState(null);
  const [logRepairNote, setLogRepairNote] = useState(null);   // projects whose change log was repaired on load

  useEffect(() => {
    let cancelled = false;
    (async () => {
      applyTheme("light");
      try {
        let d = idbAvailable() ? await idbGet(STORAGE_KEY) : null;
        // One-time migration from the legacy localStorage blob -> IndexedDB.
        if (!d) {
          const legacy = localStorage.getItem(STORAGE_KEY);
          if (legacy) {
            d = JSON.parse(legacy);
            if (idbAvailable()) {
              try { await idbSet(STORAGE_KEY, d); localStorage.removeItem(STORAGE_KEY); } catch {}
            }
          }
        }
        if (!cancelled && d) {
          if (d.projects && d.projects.length) {
            let list = d.projects;
            if (Array.isArray(list)) {
              // Put back bulk changes stored as nested change-log items (see repairNestedChangelog).
              // The save effect below writes them back, so the notice names each project changed.
              const named = [];
              list = list.map(p => {
                const r = repairNestedChangelog(p && p.changelog);
                if (!r.recovered) return p;
                named.push(`${p.name || "Unnamed project"} (${r.recovered})`);
                return { ...p, changelog:r.log };
              });
              if (named.length) setLogRepairNote(named.join(", "));
            }
            setProjects(list);
            setActiveId(d.activeId || d.projects[0].id);
          }
          if (d.theme === "dark") { setIsDark(true); applyTheme("dark"); }
        }
      } catch (e) {
        console.error("env-toolkit: failed to load saved data", e);
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const payload = { projects, activeId, theme: isDark ? "dark" : "light" };
    // Debounced so rapid edits (typing) don't rewrite the whole state on every keystroke.
    const t = setTimeout(async () => {
      try {
        if (idbAvailable()) await idbSet(STORAGE_KEY, payload);
        else localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); // fallback for very old browsers
        setSaveError(null);
      } catch (err) {
        console.error("env-toolkit: failed to save", err);
        setSaveError("Your most recent changes could NOT be saved to this browser. Export this project now (Project info → Export project) to avoid losing work.");
      }
    }, 300);
    try { localStorage.setItem("env-zoom", String(zoom)); } catch {}
    return () => clearTimeout(t);
  }, [projects, activeId, loaded, isDark, zoom]);

  // Zoom is applied on the content pane only (see <main> wrapper), not document.body —
  // that kept the sidebar unscaled and works in current Firefox. Clear any legacy body zoom.
  useEffect(() => { document.body.style.zoom = ""; }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    applyTheme(next?"dark":"light");
  };
  const handleZoom = v => { setZoom(v); localStorage.setItem("env-zoom", String(v)); };

  const [newProjectId, setNewProjectId] = useState(null);
  const createProject = () => {
    const p = newProject();
    setProjects(prev => [...prev, p]);
    setActiveId(p.id);
    setNewProjectId(p.id);
  };
  const updateProject = u => setProjects(prev => prev.map(p => p.id===u.id ? u : p));
  const duplicateProject = id => {
    const src = projects.find(p=>p.id===id);
    if (!src) return;
    const ts = Date.now();
    const newId = ts.toString();
    const copy = {
      ...src,
      id: newId,
      name: (src.name||"Unnamed")+" (copy)",
      createdAt: new Date().toISOString(),
      aspects:       (src.aspects||[]).map((a,i)       => ({ ...a, id:`${newId}-a${i}` })),
      opportunities: (src.opportunities||src.opps||[]).map((o,i) => ({ ...o, id:`${newId}-o${i}` })),
      changelog: [],
    };
    delete copy.opps; // drop any legacy mis-named field carried over by the spread
    setProjects(prev => {
      const idx = prev.findIndex(p=>p.id===id);
      const next = [...prev];
      next.splice(idx+1, 0, copy);
      return next;
    });
    setActiveId(newId);
  };
  const deleteProject = id => {
    const remaining = projects.filter(p => p.id !== id);
    setProjects(remaining);
    setActiveId(remaining.length>0 ? remaining[remaining.length-1].id : null);
  };

  if (!loaded) return (
    <div style={{ padding:"2rem", fontFamily:"var(--mono)", fontSize:12, color:"var(--muted)", background:"var(--bg)", minHeight:"100vh" }}>
      Loading...
    </div>
  );

  const active = projects.find(p => p.id === activeId) || null;

  return (
   <>
    {saveError && (
      <div role="alert" style={{ position:"fixed", top:0, left:0, right:0, zIndex:9999,
                  background:"#A32D2D", color:"#fff", padding:"10px 16px", fontSize:13, lineHeight:1.4,
                  fontFamily:T.sans, display:"flex", alignItems:"center", gap:12,
                  justifyContent:"space-between", boxShadow:"0 2px 10px rgba(0,0,0,.3)" }}>
        <span><strong>⚠ Not saved.</strong> {saveError}</span>
        <button onClick={()=>setSaveError(null)}
          style={{ flexShrink:0, background:"transparent", color:"#fff", border:"1px solid rgba(255,255,255,.6)",
                   borderRadius:5, padding:"3px 12px", fontSize:12, cursor:"pointer", fontFamily:T.sans }}>
          Dismiss
        </button>
      </div>
    )}
    {/* A fixed-height frame: the sidebar and the main column each scroll inside it, so bars and save rows
        inside the project view can stay in view */}
    <div style={{ display:"flex", height:"100vh", fontFamily:T.sans, color:T.text, background:T.bg }}>
      <Sidebar projects={projects} activeId={activeId} onSelect={setActiveId} onNew={createProject}
               isDark={isDark} onToggleTheme={toggleTheme} zoom={zoom} onZoom={handleZoom} onDuplicate={duplicateProject}
               onPortfolio={()=>{ setShowPortfolio(v=>!v); setShowLegalRefs(false); }} portfolioActive={showPortfolio}
               onLegalRefs={()=>{ setShowLegalRefs(v=>!v); setShowPortfolio(false); }} legalRefsActive={showLegalRefs}/>
      <div style={{ flex:1, minWidth:0, minHeight:0, overflow:"hidden", display:"flex", flexDirection:"column", zoom }}>
        {logRepairNote && (
          <div role="status" style={{ display:"flex", alignItems:"center", gap:12, justifyContent:"space-between",
                      padding:"8px 20px", background:T.tealBg, borderBottom:"1px solid "+T.tealBd,
                      fontSize:12, color:T.text, fontFamily:T.sans }}>
            <span><strong>Change log repaired</strong> — hidden bulk changes restored in {logRepairNote}.</span>
            <button type="button" onClick={()=>setLogRepairNote(null)}
              style={{ flexShrink:0, background:"transparent", color:T.teal, border:"1px solid "+T.tealBd,
                       borderRadius:5, padding:"3px 12px", fontSize:12, cursor:"pointer", fontFamily:T.sans }}>
              Dismiss
            </button>
          </div>
        )}
        {showLegalRefs ? (
          <div style={{ flex:1, overflow:"auto", padding:"1.5rem 1.75rem" }}>
            <h1 style={{ margin:"0 0 3px", fontSize:18, fontWeight:700, color:"var(--text)" }}>Legal &amp; regulatory references</h1>
            <p style={{ margin:"0 0 20px", fontSize:12, color:"var(--muted)" }}>
              Global — shared by every project's Risks guide-word checklist.
            </p>
            <LegalReferencesPanel/>
          </div>
        ) : showPortfolio ? (
          <div style={{ flex:1, overflow:"auto" }}>
            <PortfolioView projects={projects} onClose={()=>setShowPortfolio(false)} onSelect={setActiveId}/>
          </div>
        ) : !active ? (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
                        flex:1, gap:14, padding:"2rem" }}>
            <div style={{ width:48, height:48, background:T.teal, borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center" }}>
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                <circle cx="11" cy="11" r="9" stroke="white" strokeWidth="1.8"/>
                <path d="M11 7v4.5l2.5 2" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
            </div>
            <p style={{ fontSize:16, fontWeight:600, color:T.text, margin:0 }}>No project selected</p>
            <p style={{ fontSize:13, color:T.muted, margin:0, textAlign:"center" }}>Create a new project to get started.</p>
            <button onClick={createProject}
              style={{ padding:"9px 20px", borderRadius:7, border:"none", background:T.teal, color:"#fff",
                       fontSize:13, fontWeight:500, cursor:"pointer", fontFamily:T.sans, marginTop:4 }}>
              + New project
            </button>
          </div>
        ) : (
          <div style={{ flex:1, minHeight:0, display:"flex", flexDirection:"column" }}>
            <ProjectView key={active.id} project={active} allProjects={projects} onChange={updateProject} onDelete={()=>deleteProject(active.id)} initialTab={active.id===newProjectId?"info":undefined}/>
          </div>
        )}
      </div>
    </div>
   </>
  );
}
