// Fictional personnel. The simulation clock starts at the morning handover.
const men = 'Jon Ren Kai Dev Luis Arun Leo Omar Leon Jae Mateo Ari Sam Ravi Finn Hugo Andre Theo Samir Tomas Pablo Paolo Oscar Micah Chen Marco David Mateo-Jose Emil Ben Niko Diego'.split(' ')
const women = 'Ana Imani Mia Noor June Inez Isla Mei Grace Lina Jo Rosa Aya Pia Amara Lia Vera Jade Yara Nia Eden Asha Mira Hana Nina Cleo Sofia Bea Carmen Elena May Ruth'.split(' ')
const last = 'Okafor Santos Silva Martin Park Singh Lopez Nguyen Cruz Kim Patel Brooks Flores Haddad Reyes Jensen Tan Torres Lim Shah Diaz Mori Wang Novak Ibrahim Moreau Lee Vega Reed Sato Davis Costa Chen Romero Khan Bennett Russo Ortiz Gomez Stone Lam Ito Costa-Mora Garcia Wilson Pham Lund Mensah'.split(' ')
const backgrounds = ['grew up around the ferries in Seattle','first worked summers at a boatyard in Cebu',
  'trained on the waterfront in Oakland','moved to the coast from the Central Valley',
  'started in a family chandlery in Busan','found maritime work through an apprenticeship in Rotterdam',
  'grew up near the docks in Santos','started on a coastal service out of Vancouver',
  'spent a first season in Kaohsiung','came through a trade program in Long Beach']
const interests = ['mentors new hires','keeps a sketchbook of ports','restores wooden dinghies',
  'runs a weekend rowing club','collects old harbor charts','records oral histories of retired mariners',
  'teaches evening language classes','sails with a local club','photographs working waterfronts']
const careers = {
  Command:['led a relief team during a port closure','helped bring a new service into operation','trained a first command team'],
  Engineering:['rebuilt a generator during a refit','learned fault diagnosis in a repair yard','helped commission a new engine room'],
  Deck:['trained on a coastal feeder','learned seamanship on short island crossings','worked a winter run in the North Pacific'],
  Catering:['learned to provision long passages','started in a ferry galley','trained in a dockside restaurant'],
  Marine:['worked a first season on breakbulk ships','helped open a new berth','started out checking seals on the night shift'],
  Yard:['spent a season at a rail interchange','trained in a refrigerated depot','started at the truck gate'],
  Maintenance:['apprenticed in a chassis shop','trained in industrial electrics','helped refurbish retired handling equipment'],
  Safety:['trained as a first aider','helped map pedestrian crossings','worked on a joint safety committee'],
}
const choose = (list,n)=>list[n%list.length]
const mix = n=>Math.imul(n ^ (n>>>16),0x45d9f3b)>>>0

function identity(id,role,department,shore) {
  const n = mix(mix(id+13))
  // Scenario weights, not personal information inferred from vessel records.
  const woman = mix(n+41)%1000<(shore?140:15)
  const first = woman?women:men
  const index = id*1789%(first.length*last.length*26)
  const name = `${choose(first,index)} ${String.fromCharCode(65+Math.floor(index/first.length)%26)}. ${choose(last,Math.floor(index/(first.length*26)))}`
  const years = /master|chief|director|superintendent/i.test(role)?14+n%18:/cadet/i.test(role)?1+n%3:1+n%15
  const story = `${choose(first,index)} ${choose(backgrounds,n)} and ${choose(careers[department],n>>>16)}. ${years} ${years===1?'year':'years'} in maritime work; ${choose(interests,n>>>10)} off duty.`
  return {id,name,story,years,woman,seed:mix(n+73)}
}

// Individuals keep their own work, interruptions and supervisor's inbox.
// External orders come from an actual machine or ship, not the viewed camera.
function start(person,task,location,now,until,order=false) {
  person.task = task
  person.location = location
  person.since = now
  person.until = until
  person.ordered = order
}

function finish(person,at) {
  person.done++
  person.last = person.task
  person.finished = at
  const supervisor = person.manager
  if (supervisor && !person.review) {
    supervisor.inbox.set(person.id,{id:person.id,name:person.name,last:person.last})
  }
  person.review = false
}

function plan(person,now) {
  const {inbox,tasks,home,id,done} = person
  // A supervisor alternates rounds and sign-offs, avoiding starvation of either.
  const report = inbox.size && done%2 ? inbox.values().next().value : null
  let job
  if (report) {
    inbox.delete(report.id)
    person.review = true
    job = `Review ${report.name}’s report · ${report.last}`
  } else {
    job = choose(tasks,person.step++)
  }
  const duration = (report?12:32)+mix(id*719+done)%34
  start(person,job,home,now,now+duration)
}

function reset(person) {
  person.step = person.id%person.tasks.length
  person.done = 0
  person.last = person.task = ''
  person.finished = null
  person.resting = false
  person.ordered = person.review = false
  person.inbox.clear()
}

export function company(index,name,shore=false) {
  const members = [], posts = new Map()
  const team = {index,name,shore,members,now:0,phase:'',posts}
  function add(key,role,boss,home,tasks,shift=null) {
    const id = index*256+members.length
    const manager = boss ? posts.get(boss)?.find(p=>p.shift===shift || p.shift===null) : null
    if (boss && !manager) throw new Error(`Unstaffed supervisor: ${boss} on ${name}`)
    const department = !manager?'Command':manager.manager?manager.department:
      shore?role.replace(/ (superintendent|supervisor|manager)$/i,''):
      key==='ce'?'Engineering':key==='cook'?'Catering':'Deck'
    const person = {...identity(id,role,department,shore),team,key,role,department,manager,home,tasks,shift,reports:[],inbox:new Map()}
    reset(person)
    members.push(person)
    manager?.reports.push(person)
    if (!posts.has(key)) posts.set(key,[])
    posts.get(key).push(person)
    return person
  }
  const watch = now=>Math.floor(now/(shore?28800:14400))%3
  function at(key,now=team.now) {
    const post = posts.get(key)
    if (!post) throw new Error(`Unknown post ${key} on ${name}`)
    return post.length===1?post[0]:post[watch(now)]
  }
  const period = shore?28800:14400
  let deadline = 0
  function assign(now,orders) {
    const hour = Math.floor(now/3600)%24
    deadline = Math.min((Math.floor(now/period)+1)*period,(Math.floor(now/3600)+1)*3600)
    for (const p of members) {
      const relief = p.shift!==null?p.shift!==watch(now):hour>=(shore?10:12) && !orders[p.key]
      const order = relief?'Off watch · Rest and recovery':orders[p.key]
      if (p.ordered && p.task===order) continue
      if (p.task && !p.resting && (p.ordered || now>=p.until)) {
        finish(p,now)
        p.task = ''
      } else if (p.resting!==relief || order) {
        p.task = ''
        p.review = false
      }
      p.resting = relief
      if (order) {
        start(p,order,relief?(shore?'Off site':'Accommodation'):p.home,now,Infinity,true)
        continue
      }
      if (!p.task) plan(p,now)
      deadline = Math.min(deadline,p.until)
    }
  }
  function update(now,phase,orders) {
    if (now<team.now) {
      for (const p of members) reset(p)
      deadline = 0
      team.orders = orders
    }
    while (deadline<now) assign(deadline,deadline===0?orders:team.orders)
    if (deadline===now || orders!==team.orders) assign(now,orders)
    team.orders = orders
    team.now = now
    team.phase = phase
  }
  return Object.assign(team,{add,at,watch,update})
}

export function shipCompany(index,name,tanker=false) {
  const team = company(index,name)
  const {add} = team
  add('master','Master',null,'Bridge',['Review passage plan','Review bridge and engine logs','Confer with the chief officer'])
  add('chief','Chief officer','master','Cargo control',['Check trim and stability','Review cargo plan','Approve deck work list'])
  add('bosun','Bosun','chief','Foredeck',['Inspect mooring lines','Check deck fittings','Brief the deck party'])
  add('deck','Ordinary seafarer','bosun','Foredeck',['Check line condition','Inventory deck stores','Inspect lashings'])
  add('deck2','Ordinary seafarer','bosun','Deck store',['Inventory spares','Prepare deck tools','Return gear to lockers'])
  add('cadet','Deck cadet','chief','Chart room',['Update arrival checklist','Reconcile cargo log','Study port notices'])
  add('ce','Chief engineer','master','Engine control',['Review machinery trends','Approve planned maintenance','Check fuel budget'])
  add('eto','Electro-technical officer','ce','Electrical workshop',['Check alarm history','Review generator loads','Test standby lighting'])
  add('fitter','Fitter','ce','Workshop',['Measure wear on removed parts','Log spare parts','Prepare workshop tools'])
  add('trainee','Engine cadet','ce','Engine control',['Enter plant readings','Update maintenance record','Shadow duty engineer'])
  add('cook','Chief cook','master','Galley',['Plan meals around watch relief','Check cold-store temperatures','Prepare crew meals'])
  add('steward','Steward','cook','Mess',['Set mess tables','Restock water and provisions','Clean mess after service'])
  for (let s=0;s<3;s++) {
    add('oow',['Third officer','Second officer','Relief deck officer'][s],'chief','Bridge wing',
      ['Check bearing drift','Update bridge log','Review next waypoint'],s)
    add('ab','Able seafarer · lookout','bosun','Bridge wing',['Scan for crossing craft','Report relative bearings','Check visibility'],s)
    add('helm','Able seafarer · helm','bosun','Bridge',['Check heading against track','Report course to officer of the watch'],s)
    add('engine',['Fourth engineer','Second engineer','Third engineer'][s],'ce','Engine control',
      ['Log machinery temperatures','Check auxiliary loads','Review fuel transfer log'],s)
    add('oiler','Motorman','engine','Engine room',['Inspect pump readings','Record oil levels','Complete machinery rounds'],s)
  }
  if (tanker) add('pump','Pump operator','chief','Pump control',['Log tank levels','Reconcile manifold checklist','Report tank temperatures'])
  team.sail = (now,phase)=>{
    if (team.phase===phase && team.orders) return team.update(now,phase,team.orders)
    const orders = {}
    if (phase==='Waiting') {
      orders.oow = 'Anchor watch · Compare swing with the recorded center'
      orders.ab = 'Maintain lookout for traffic through the anchorage'
      orders.helm = 'Log anchor bearings and weather'
      orders.engine = 'Monitor hotel load on auxiliary power'
    } else if (/cargo|lock|hoist|lower|crossing|releasing|trucks|alongside/i.test(phase)) {
      orders.chief = `Coordinate with the terminal · ${phase}`
      orders.bosun = 'Check line tension as the ship changes draft'
      orders.deck = 'Report mooring condition to the bosun'
      orders.oow = 'Maintain alongside watch'
      orders.ab = 'Watch the waterside exclusion area'
    } else if (phase!=='At berth') {
      if (phase!=='Underway') orders.master = `Direct the bridge team · ${phase}`
      orders.oow = `Monitor track and speed · ${phase}`
      orders.helm = `Follow bridge course orders · ${phase}`
      orders.ab = 'Report traffic and distance off the quay'
      orders.engine = `Monitor propulsion demand · ${phase}`
      if (/approach|departure|turning/i.test(phase)) {
        orders.bosun = 'Lead forward mooring party'
        orders.deck = 'Tend forward lines under bosun’s direction'
      }
    }
    team.update(now,phase,orders)
  }
  team.sail(0,'At berth')
  return team
}

export function terminalCompany(index,name,main=false) {
  const team = company(index,name,true)
  const {add} = team
  add('director','Terminal director',null,'Operations office',['Review berth utilization','Check shift coverage','Review vessel turnaround'])
  add('super','Marine superintendent','director','Planning office',['Check berth windows','Review stow plan','Assign the next vessel gang'])
  add('yard','Yard superintendent','director','Yard office',['Review stack capacity','Allocate yard blocks','Check gate throughput'])
  add('maintenance','Maintenance supervisor','director','Workshop',['Prioritize equipment checks','Order service parts','Review equipment returns'])
  add('safety','Safety manager','director','Operations office',['Review access logs','Check shift incident reports','Audit pedestrian routes'])
  for (let s=0;s<3;s++) {
    const post = (key,role,boss,home,tasks)=>add(key,role,boss,home,tasks,s)
    post('foreman','Stevedore foreman','super','Quay office',['Brief the ship gang','Verify crane assignments','Check transfer permits'])
    post('planner','Vessel planner','super','Planning office',['Match bay plan to manifest','Sequence container moves','Check cargo exceptions'])
    post('dispatch','Yard dispatcher','yard','Dispatch',['Reserve chassis','Check lane occupancy','Confirm stack slot'])
    post('clerk','Tally clerk','foreman','Quay office',['Reconcile seal numbers','Post move receipt','Report discrepancies'])
    post('gate','Gate clerk','yard','Gatehouse',['Verify truck appointment','Match box to release','Update gate register'])
    post('mechanic','Equipment mechanic','maintenance','Workshop',['Inspect idle chassis','Record service condition','Return equipment to dispatch'])
    for (let i=0;i<3;i++) {
      post(`sts${i}`,'Ship-to-shore operator','foreman',`Crane 0${i+1}`,['Inspect spreader display','Confirm radio link','Review next bay assignment'])
      post(`truck${i}`,'Transfer driver','dispatch',`Chassis 0${i+1}`,['Check chassis readiness','Await lane assignment','Check manifest'])
    }
    if (!main) continue
    for (let i=0;i<10;i++) post(`driver${i}`,'Yard tractor driver','dispatch',`Yard tractor ${i+1}`,['Verify route','Check next work order'])
    for (let i=0;i<5;i++) post(`rtg${i}`,'Yard gantry operator','dispatch',`Gantry ${i+1}`,['Confirm slot allocation','Inspect hoist readout'])
    const trades = [
      ['Signal person','foreman',['Check sight line to cab','Confirm hand signals','Report clear landing area']],
      ['Lashing hand','foreman',['Inspect lashings inventory','Count returned fittings','Prepare next gang’s tools']],
      ['Reefer technician','maintenance',['Check reefer alarms','Log temperature readings','Report exceptions']],
      ['Safety observer','safety',['Inspect pedestrian barrier','Check crossing clearance','Record patrol findings']],
      ['Cargo checker','clerk',['Read container marks','Check seal register','Flag manifest exceptions']],
      ['Mooring hand','foreman',['Check mooring area','Report line condition','Inspect bollard clearances']],
      ['Yard coordinator','dispatch',['Survey chassis queue','Confirm next block','Relay lane availability']],
    ]
    for (let i=0;i<14;i++) {
      const [role,boss,tasks] = trades[i%trades.length]
      post(`walk${i}`,role,boss,`Apron sector ${i+1}`,tasks)
    }
  }
  team.update(0,'Shift handover',{})
  if (main) team.yard = yardDispatch(team)
  return team
}

// A released chassis must reach the interchange and be tallied before a
// gantry can accept it. Each operator finishes the current move first.
function yardDispatch(team) {
  const pending = [], cranes = []
  let previous
  function assign(i,start,side,box) {
    const operator = team.at(`rtg${i}`,Math.max(0,start))
    const duration = 84-operator.years+mix(operator.id+start)%11
    cranes[i] = {start,end:start+duration,side,box}
  }
  function step(clock,t,moves,orders) {
    if (!clock) {
      previous = undefined
      pending.length = 0
      for (let i=0;i<5;i++) assign(i,-i*13,i%2?1:-1)
    }
    for (const [i,{depart}] of moves.entries()) {
      if (previous<depart && t>=depart) {
        pending.push({box:`SNDU 0${14320+i}`,arrival:clock+Math.ceil(135/6),checked:false})
      }
    }
    previous = t
    const clerk = team.at('clerk',clock)
    for (const load of pending) {
      if (clock<load.arrival || load.checked) continue
      if (!load.ready) load.ready = clock+18-Math.floor(clerk.years/2)
      if (clock<load.ready) {
        orders.clerk = `Verify seal and chassis · ${load.box}`
        break
      }
      load.checked = true
    }
    for (const [i,job] of cranes.entries()) {
      if (clock>=job.end) {
        const load = pending[0]?.checked?pending.shift():null
        if (load) orders.dispatch = `Assign ${load.box} to gantry ${i+1}`
        assign(i,clock,-job.side,load?.box)
      }
      const {side,box} = cranes[i]
      orders[`rtg${i}`] = `${box?`Stack ${box}`:'Reshuffle yard stock'} · ${side<0?'Eastbound':'Westbound'}`
    }
  }
  function angle(i,time) {
    const {start,end,side} = cranes[i]
    return Math.PI*((time-start)/(end-start)+side*.5)
  }
  return {step,angle}
}

// Each auxiliary quay has one shared transfer lane. Its next work order can
// only start when the previous assignee signs off. Motion follows job progress.
const handoffs = [
  ['planner',0,'Reconcile the inbound bay plan',13],
  ['dispatch',30,'Dispatch chassis to the loading lane',82],
  ['foreman',46,'Position crane gang over assigned bays',48],
  ['sts2',52,'Secure forward spreader and confirm locks',18],
  ['sts1',62,'Hoist midship box clear of the stack',30],
  ['sts0',72,'Bring aft lift to transfer height',30],
  ['sts2',83,'Land forward box on chassis',33],
  ['sts1',92,'Land midship box on chassis',27],
  ['sts0',102,'Land aft box on chassis',30],
  ['clerk',109,'Verify chassis and record released boxes',21],
  ['dispatch',152,'Route loaded tractors to the yard',129],
]
export function dispatchQuay(team,offset) {
  let cursor = 0, startTime = 0, from = 0, reverse = false
  let job
  function issue() {
    const [key,to,description,duration] = handoffs[cursor]
    const actor = team.at(key,Math.max(0,startTime-offset))
    const speed = 1+actor.years*.009
    const task = reverse ? `Load ship · ${key.startsWith('sts')?'Transfer box from chassis to bay':({
      dispatch:'Position and clear chassis',clerk:'Confirm load sequence',foreman:'Supervise final lift',planner:'Close stow plan',
    })[key]}` : description
    job = {key,actor,task,to:reverse?(handoffs[cursor-1]?.[1]??0):to,end:startTime+duration/speed}
  }
  return now=>{
    const t = now+offset
    if (!job || t<startTime) {
      cursor = startTime = from = 0
      reverse = false
      issue()
    }
    while (t>=job.end) {
      startTime = job.end
      from = job.to
      if (cursor===(reverse?0:handoffs.length-1)) reverse = !reverse
      else cursor += reverse?-1:1
      issue()
    }
    const progress = (t-startTime)/(job.end-startTime)
    return {time:from+(job.to-from)*progress,reverse,job,progress}
  }
}
