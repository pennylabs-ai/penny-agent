import Penny.Brief

/-!
# The engine

`step` takes the state, the time and one event, and gives the next state, whose `out` lists what the
host has to do. It is a pure function. First it takes the event in (`absorb`), then it does all it
can without a model (`drive`), and only then does it ask the model, or wait (`rest`).

There is one place that starts application code (`launch`), one that says exact words (`utter`) and
one that passes on the words of the model (`voice`). The guarantees are proved about those.
-/

namespace Penny

/-- How application code ended. -/
inductive Outcome
  | ok (value : Value)
  /-- A clear no: not found, not allowed, not available. -/
  | no (reason : String)
  /-- It threw, or never answered. -/
  | broke (reason : String)
deriving Repr, DecidableEq

inductive Event
  | begin
  /-- The person started to talk. -/
  | speaking
  /-- The person has probably finished. This is what they said so far. -/
  | maybe (text : String) (plain : String)
  /-- The person has finished. `plain` is `text` in lower case and without punctuation; it is empty
  if it was only noise. `seen` is the last turn they had seen when they began, if the host can
  tell. -/
  | said (text : String) (plain : String) (seen : Option Nat)
  /-- They used a button to answer the question that was put in `turn`. -/
  | pressed (yes : Bool) (turn : Nat)
  /-- All of this has been played or shown. -/
  | heard (id : Nat)
  /-- It was interrupted, and this is what they heard of it. -/
  | cut (id : Nat) (text : String)
  /-- The next words of the model. -/
  | spoke (call : Nat) (text : String)
  /-- How the reply to the question of this call was read. -/
  | read (call : Nat) (reading : Reading)
  | noted (call : Nat) (notes : Notes)
  /-- The model call is over. -/
  | thought (call : Nat)
  | lost (call : Nat)
  | ran (run : Nat) (outcome : Outcome)
  /-- The application supplies a `given` fact, or takes it back. -/
  | told (fact : String) (value : Option Value)
  | tick
deriving Repr, DecidableEq

/-! ## Talking -/

/-- Something of ours is still being played. -/
def audible (s : State) : Bool :=
  s.talk.any fun t => t.hearing == .saying


def Agent.isAgree (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.agrees).getD false

/-- We have asked for a yes, so it is their turn. -/
def asking (a : Agent) (s : State) : Bool :=
  s.question.isSome
    || s.talk.any fun t => t.hearing == .saying && (t.line.map fun l => a.isAgree l).getD false

/-- Says exact words. Never while the person is talking. -/
def utter (text : String) (line : Option String) (inputs : List Input) (s : State) : State :=
  if s.person || text.isEmpty then s else
  { s with
    nextId := s.nextId + 1
    talk := s.talk ++ [{ id := s.nextId, who := .agent, text := text, hearing := .saying,
                         line := line, inputs := inputs }]
    owed := none
    quiet := none
    out := s.out ++ [.say s.nextId text, .close s.nextId] }

/-- Passes on words of the model. Never while the person is talking. -/
def voice (id : Nat) (text : String) (s : State) : State :=
  if s.person || text.isEmpty then s else
  { s with
    talk :=
      if s.talk.any fun t => t.id == id then
        s.talk.map fun t =>
          if t.id == id && t.line.isNone then { t with text := t.text ++ text } else t
      else s.talk ++ [{ id := id, who := .agent, text := text, hearing := .saying }]
    owed := none
    quiet := none
    out := s.out ++ [.say id text] }

/-- Abandons the model call. If nothing came of it yet, there is still something to respond to. -/
def dropThought (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    { s with
      thought := none
      news := s.news || !t.noted || t.held
      out := s.out ++ [.forget t.id] }

def handOff (reason : String) (s : State) : State :=
  { dropThought s with over := true, out := (dropThought s).out ++ [.handoff reason] }

def refuse (why : String) (s : State) : State :=
  { s with refused := s.refused ++ [why] }

/-! ## Yes and no -/

/-- The person agreed to exactly the values in `q`. If any of them has changed since, it is no
agreement to anything we would do now, and the engine will ask again. -/
def grant (a : Agent) (now : Time) (trust : Trust) (q : Question) (s : State) : State :=
  let s := { s with question := none, unread := false }
  match a.find q.fact with
  | none => s
  | some f =>
    if f.agrees && f.ready s.known && current q.inputs s.known then
      { s with
        known := learn s.known
          { fact := f.name, value := { data := "true", text := "yes" }, trust := trust,
            inputs := q.inputs, since := now } }
    else s

def decline (q : Question) (s : State) : State :=
  { s with question := none, declined := s.declined ++ [q] }

/-- Acts on how their reply was read. A reply that is neither yes nor no leaves things open, and the
question is put again later. -/
def judge (a : Agent) (now : Time) (q : Question) (reading : Reading) (s : State) : State :=
  match reading with
  | .yes => grant a now .heard q s
  | .no => decline q s
  | .other => { s with question := none }

/-! ## Taking notes -/

/-- They said the same again, so what failed with it may be tried once more. -/
def insist (fact : String) (s : State) : State :=
  { s with
    failures := s.failures.map fun x =>
      if x.inputs.any fun i => i.fact == fact then { x with again := true } else x }

/-- Records what the model noted. Only their latest words can change something we already know. -/
def keep (now : Time) (f : Fact) (value : Value) (trust : Trust) (fresh : Bool) (s : State) :
    State :=
  let old := look s.known f.name
  if (old.map fun k => k.value.data == value.data).getD false then
    if fresh then insist f.name s else s
  else if old.isSome && !fresh then s
  else if f.ready s.known then
    { s with
      known := learn s.known
        { fact := f.name, value := value, trust := trust, inputs := f.gather s.known,
          since := now } }
  else refuse ("It is too early for " ++ f.name ++ ".") s

def takeNote (now : Time) (f : Fact) (n : Note) (s : State) : State :=
  let fresh := quotedNow s.talk n.quote
  match f.how with
  | .infer => keep now f { n.value with items := [] } .assumed true s
  | .ask =>
    if quoted s.talk n.quote then keep now f { n.value with items := [] } .heard fresh s
    else refuse ("They did not say \"" ++ n.quote ++ "\" for " ++ f.name ++ ".") s
  | .pick list =>
    match (look s.known list).bind fun k => k.value.items.find? fun i => i.text == n.value.text with
    | none => refuse (n.value.text ++ " is not one of the choices for " ++ f.name ++ ".") s
    | some item =>
      if quoted s.talk n.quote then keep now f item.value .heard fresh s
      else refuse ("They did not say \"" ++ n.quote ++ "\" for " ++ f.name ++ ".") s
  | _ => refuse ("You cannot note " ++ f.name ++ ".") s

/-- In the order of the configuration, so that it does not matter in which order they were noted. -/
def takeAll (a : Agent) (now : Time) (notes : List Note) (s : State) : State :=
  a.facts.foldl (fun s f =>
    match notes.find? fun n => n.fact == f.name with
    | some n => takeNote now f n s
    | none => s) s

/-! ## Starting work -/

/-- The only place that starts application code. -/
def launch (a : Agent) (now : Time) (f : Fact) (known : List Known) (aside : Bool) (s : State) :
    State :=
  if !f.ready known then s else
  let inputs := f.gather known
  { s with
    nextId := s.nextId + 1
    runs := s.runs ++ [{ id := s.nextId, fact := f.name, inputs := inputs, since := now,
                         aside := aside }]
    -- A yes is good for one piece of work.
    known := if f.acts then
        forgetAll s.known ((inputs.filter fun i => a.isOnce i.fact).map fun i => i.fact)
      else s.known
    news := s.news && !f.acts
    out := s.out ++ [.run s.nextId f.name inputs] }

def waitLine (f : Fact) : Line :=
  match f.how with
  | .run _ wait _ _ _ => wait
  | _ => []

/-- Tells the person what we are waiting for. -/
def tellWait (a : Agent) (r : Run) (s : State) : State :=
  match a.find r.fact with
  | none => s
  | some f =>
    let s := utter (fill (waitLine f) r.inputs) none [] s
    { s with runs := s.runs.map fun x => if x.id == r.id then { x with told := true } else x }

/-- Work that changes something is announced at once: they have just told us to do it. -/
def start (a : Agent) (now : Time) (f : Fact) (s : State) : State :=
  let s := launch a now f s.known false s
  match s.runs.getLast? with
  | some r => if f.acts && s.owed.isSome && r.fact == f.name then tellWait a r s else s
  | none => s

/-- A lookup with other values. Nothing that we know changes. -/
def suppose (a : Agent) (now : Time) (s : State) (x : Suppose) : State :=
  match a.find x.fact with
  | none => refuse ("There is no " ++ x.fact ++ ".") s
  | some f =>
    match f.how with
    | .run false _ _ _ _ =>
      let other := (takeAll a now x.given s).known
      if f.ready other then launch a now f other true s
      else refuse ("There is not enough to look up " ++ f.name ++ " yet.") s
    | _ => refuse ("Only a lookup can be tried out, not " ++ f.name ++ ".") s

/-! ## Moves that need no model -/

inductive Move
  | start (fact : String)
  | tell (fact : String)
  /-- Report finished work. -/
  | report (text : String)
  /-- They have what they wanted. -/
  | close (want : String)
deriving Repr, DecidableEq

/-- The model is not in the middle of saying something. -/
def settled (s : State) : Bool :=
  (s.thought.map fun t => !t.held && (t.noted || t.muted)).getD true

/-- We may put in a word. -/
def free (a : Agent) (s : State) : Bool :=
  !s.person && !asking a s && settled s

/-- Turns the next thing to do into a move, if now is the time for it. Nothing is changed, and no
yes is asked for, while there are words of the person that we have not understood. -/
def Todo.move (a : Agent) (s : State) (t : Todo) : Option Move :=
  match t with
  | .start fact => if !a.isAct fact || (free a s && !s.unread) then some (.start fact) else none
  | .tell fact => if free a s && !(a.isAgree fact && s.unread) then some (.tell fact) else none
  | _ => none

def nextMove (a : Agent) (s : State) : Option Move :=
  match s.wants.find? fun w => ((a.find w).map fun f => f.holds s).getD true with
  | some w => some (.close w)
  | none =>
    match s.receipts.head? with
    | some text =>
      if free a s then some (.report text)
      else ((a.always.flatMap fun w => plan a s w) ++ focus a s).findSome? fun t => t.move a s
    | none => ((a.always.flatMap fun w => plan a s w) ++ focus a s).findSome? fun t => t.move a s

/-- Says a line of the configuration. -/
def tell (f : Fact) (s : State) : State :=
  match f.how with
  | .say line agree _ =>
    if !f.ready s.known then s else
    let inputs := f.gather s.known
    let q : Question := { turn := s.nextId, fact := f.name, inputs := inputs }
    let s := utter (fill line inputs) (some f.name) inputs s
    if agree then { s with asked := s.asked ++ [q], news := false } else s
  | _ => s

def perform (a : Agent) (now : Time) (m : Move) (s : State) : State :=
  match m with
  | .start fact => ((a.find fact).map fun f => start a now f s).getD s
  | .tell fact => ((a.find fact).map fun f => tell f s).getD s
  | .report text => { utter text none [] s with receipts := s.receipts.drop 1 }
  | .close want => { s with wants := s.wants.filter fun w => w != want, news := true }

/-- Does everything that can be done without a model. -/
def drive (a : Agent) (now : Time) : Nat → State → State
  | 0, s => s
  | fuel + 1, s =>
    match nextMove a s with
    | some m => drive a now fuel (perform a now m s)
    | none => s

/-! ## The model's words and notes -/

/-- They ask for something. If we had given up on it, we take it up again, unless they have just
said no to it. -/
def want (a : Agent) (name : Option String) (refused : Bool) (s : State) : State :=
  match name with
  | none => s
  | some w =>
    match if a.can.contains w then a.find w else none with
    | none => refuse ("They cannot ask for " ++ w ++ ".") s
    | some f =>
      if f.holds s then s
      else
        { s with
          wants := w :: s.wants.filter fun x => x != w
          asked := if refused then s.asked else []
          declined := if refused then s.declined else [] }

def takeNotes (a : Agent) (now : Time) (refused : Bool) (notes : Notes) (s : State) : State :=
  let s := want a notes.want refused
    { s with unread := false, refused := s.refused ++ notes.faults }
  let s := takeAll a now notes.facts s
  let s := notes.suppose.foldl (suppose a now) s
  let s :=
    { s with
      wants := s.wants.filter fun w => some w != notes.drop
      patient := notes.wait
      leaving := notes.bye }
  if notes.human && a.human then handOff "they need a person" s else s

/-- The model call is over. If there is something to ask for that the model did not know about, it
gets another turn. -/
def wrapUp (a : Agent) (t : Thought) (s : State) : State :=
  let s :=
    { s with
      thought := none
      lost := 0
      unread := false
      out := if s.talk.any fun x => x.id == t.id then s.out ++ [.close t.id] else s.out }
  let gaps := missing a s
  let hanging := !gaps.isEmpty && !s.patient && !s.leaving
    && !gaps.any fun x => t.shown.contains x || t.asked.contains x
  if (hanging || !s.refused.isEmpty) && s.extra < 2 then
    { s with news := true, extra := s.extra + 1 }
  else s

/-- Goes on with a thought once nothing holds it back any more: first how their reply was read, then
its words, then its notes. After a yes the engine goes ahead and the words are not spoken, because
"All done!" would come too early. -/
def proceed (a : Agent) (now : Time) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.held then s else
    let s := (t.question.map fun q => judge a now q (t.reading.getD .other) s).getD s
    let muted := t.muted || t.reading == some .yes
    let refused := t.reading == some .no
    let next : Thought :=
      { t with question := none, words := "", muted := muted, notes := none }
    let s := { s with thought := some next }
    let s := if muted then s else voice t.id t.words s
    let s := (t.notes.map fun notes => takeNotes a now refused notes s).getD s
    if t.finished && s.thought.isSome then wrapUp a next s else s

def onSpoke (call : Nat) (text : String) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.noted || t.muted then s
    else if t.held then { s with thought := some { t with words := t.words ++ text } }
    else voice call text s

def onRead (a : Agent) (now : Time) (call : Nat) (reading : Reading) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.question.isNone || t.reading.isSome then s
    else proceed a now { s with thought := some { t with reading := some reading } }

def onNoted (a : Agent) (now : Time) (call : Nat) (notes : Notes) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.noted then s
    else
      proceed a now
        { s with
          thought := some { t with noted := true, notes := some notes, asked := notes.asked } }

def onThought (a : Agent) (now : Time) (call : Nat) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call then s
    else proceed a now { s with thought := some { t with finished := true } }

/-- Asks the model. `guess` is set while it is not certain that they have finished. -/
def think (a : Agent) (now : Time) (guess : Option String) (s : State) : State :=
  let exchange := exchange s
  { s with
    nextId := s.nextId + 1
    thought := some
      { id := s.nextId, since := now, guess := guess, shown := missing a s
        question := if exchange.isSome then s.question else none }
    news := false
    lull := false
    refused := []
    out := s.out ++ [.think s.nextId (brief a s) exchange] }

/-! ## Taking events in -/

/-- Adds the person's words to the conversation. -/
def hear (text plain : String) (seen : Option Nat) (s : State) : State :=
  { s with
    unread := true
    nextId := s.nextId + 1
    talk := s.talk ++ [{ id := s.nextId, who := .person, text := text, plain := plain }]
    question := s.question.map fun q =>
      { q with replied := q.replied || q.turn ≤ seen.getD q.turn } }

/-- A new turn for the person starts the count of everything afresh. -/
def fresh (a : Agent) (now : Time) (s : State) : State :=
  { s with
    person := false
    owed := some (now + a.pace.first)
    quiet := none
    fillers := 0
    nudged := 0
    lull := false
    refused := []
    extra := 0
    patient := false
    leaving := false }

/-- They had indeed finished, so what was prepared is good. Otherwise it is thrown away. -/
def onSaid (a : Agent) (now : Time) (text plain : String) (seen : Option Nat) (s : State) : State :=
  if plain.isEmpty then { s with person := false }
  else
    let ready := s.thought.bind fun t =>
      if t.guess == some plain && !s.news && seen.isNone then some t else none
    let s := hear text plain seen (fresh a now s)
    match ready with
    | some t => proceed a now { s with thought := some { t with guess := none } }
    | none => { dropThought s with news := true }

/-- Starts on an answer before it is certain that they have finished. Nothing comes of it until it
is: its words and its notes are kept back. -/
def onMaybe (a : Agent) (now : Time) (text plain : String) (s : State) : State :=
  let same := (s.thought.map fun t => t.guess == some plain).getD false
  let s := { s with person := true }
  if plain.isEmpty || same then s
  else
    let s := dropThought s
    let next := think a now (some plain) (hear text plain none s)
    { next with talk := s.talk, question := s.question, unread := s.unread }

/-- A button leaves nothing to read. -/
def onPressed (a : Agent) (now : Time) (yes : Bool) (turn : Nat) (s : State) : State :=
  match s.question.bind fun q => if q.turn == turn then some q else none with
  | none => s
  | some q =>
    let s := dropThought (hear (if yes then "[yes]" else "[no]") "" none (fresh a now s))
    if yes then { grant a now .verified q s with news := false }
    else { decline q s with news := true }

/-- What we said has reached them, all of it or in part. -/
def reached (a : Agent) (now : Time) (t : Turn) (all : Bool) (s : State) : State :=
  match t.line.bind fun name => a.find name with
  | none => s
  | some f =>
    match f.how with
    | .say line true _ =>
      let core := fill (gist line) t.inputs
      if (all && !s.person) || (!(gist line).isEmpty && Text.has t.text core) then
        { s with question := some { turn := t.id, fact := f.name, inputs := t.inputs } }
      else s
    | .say _ false _ =>
      if all && current t.inputs s.known then
        { s with
          known := learn s.known
            { fact := f.name, value := { data := "true", text := "told" }, trust := .verified,
              inputs := t.inputs, since := now } }
      else s
    | _ => s

def onHeard (a : Agent) (now : Time) (id : Nat) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    reached a now t true
      { s with
        talk := s.talk.map fun x =>
          if x.id == id && x.hearing == .saying then { x with hearing := .heard } else x }

def onCut (a : Agent) (now : Time) (id : Nat) (text : String) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    if text.isEmpty then
      { s with talk := s.talk.filter fun x => !(x.id == id && x.hearing == .saying) }
    else
      reached a now { t with text := text } false
        { s with
          talk := s.talk.map fun x =>
            if x.id == id && x.hearing == .saying then { x with hearing := .cut, text := text }
            else x }

/-- Everything that was looked up, as opposed to said or done. -/
def Agent.lookedUp (a : Agent) : List String :=
  a.facts.filterMap fun f =>
    match f.how with
    | .run false _ _ _ _ => some f.name
    | _ => none

/-- Work that changed something is done. What we say about it comes from the values it was done
with, even if the person has changed their mind since. -/
def finish (a : Agent) (now : Time) (f : Fact) (r : Run) (value : Value) (fresh : Bool)
    (s : State) : State :=
  match f.how with
  | .run true _ done _ changes =>
    let text := fill done (r.inputs ++ [{ fact := f.name, value := value, trust := .verified }])
    { s with
      deeds := s.deeds ++ [{ fact := f.name, inputs := r.inputs, value := value, since := now }]
      wants := if fresh then s.wants.filter fun w => w != f.name else s.wants
      receipts := if done.isEmpty then s.receipts else s.receipts ++ [text]
      known := forgetAll s.known (changes.getD a.lookedUp) }
  | _ => s

def Run.failed (r : Run) (reason : String) (broke : Bool) : Failure :=
  { id := r.id, fact := r.fact, inputs := r.inputs, reason := reason, broke := broke }

def onRan (a : Agent) (now : Time) (id : Nat) (outcome : Outcome) (s : State) : State :=
  match s.runs.find? fun r => r.id == id with
  | none => s
  | some r =>
    let waited := r.aside || r.late || a.isAct r.fact
      || (focus a s).any fun x => x == .busy r.fact
    let s :=
      { s with
        runs := s.runs.filter fun x => x.id != id
        failures := s.failures.filter fun x => x.id != id
        news := s.news || waited }
    let inputs := lasting a r.inputs
    let shown := inputs.filter fun i => !((a.find i.fact).map fun g => g.secret).getD true
    match a.find r.fact with
    | none => s
    | some f =>
      match outcome with
      | .ok value =>
        if r.aside then
          { s with asides := s.asides ++
              [f.name ++ " with " ++ ", ".intercalate (shown.map fun i => i.value.text) ++ ": "
                ++ (if f.secret then "known" else value.text)] }
        else
          let fresh := current inputs s.known
          let s :=
            if fresh then
              { s with
                known := learn s.known
                  { fact := f.name, value := value, trust := .verified, inputs := inputs,
                    since := now } }
            else s
          finish a now f r value fresh s
      | .no reason =>
        if r.aside then { s with asides := s.asides ++ [f.name ++ ": " ++ reason] }
        else { s with failures := s.failures ++ [r.failed reason false] }
      | .broke reason =>
        if r.aside then { s with asides := s.asides ++ [f.name ++ ": it could not be looked up"] }
        else { s with failures := s.failures ++ [r.failed reason true] }

def onLost (a : Agent) (call : Nat) (s : State) : State :=
  if !(s.thought.map fun t => t.id == call).getD false then s
  else
    let s := dropThought s
    let s := { s with lost := s.lost + 1 }
    if s.lost < 2 || s.person then { s with news := true }
    else
      let s := { utter a.fallback none [] s with news := false, unread := false }
      if a.human && 4 ≤ s.lost then handOff "the model cannot be reached" s else s

def onTold (a : Agent) (now : Time) (fact : String) (value : Option Value) (s : State) : State :=
  match a.find fact with
  | none => s
  | some f =>
    match f.how, value with
    | .given, some v =>
      { s with
        known := learn s.known { fact := f.name, value := v, trust := .verified, since := now }
        news := s.news || !s.wants.isEmpty }
    | .given, none => { s with known := forgetAll s.known [f.name] }
    | _, _ => s

def absorb (a : Agent) (now : Time) (e : Event) (s : State) : State :=
  match e with
  | .begin => s
  | .speaking =>
    let s := dropThought s
    { s with
      person := true
      owed := none
      quiet := none
      out := if audible s then s.out ++ [.hush] else s.out }
  | .maybe text plain => onMaybe a now text plain s
  | .said text plain seen => onSaid a now text plain seen s
  | .pressed yes turn => onPressed a now yes turn s
  | .heard id => onHeard a now id s
  | .cut id text => onCut a now id text s
  | .spoke call text => onSpoke call text s
  | .read call reading => onRead a now call reading s
  | .noted call notes => onNoted a now call notes s
  | .thought call => onThought a now call s
  | .lost call => onLost a call s
  | .ran id outcome => onRan a now id outcome s
  | .told fact value => onTold a now fact value s
  | .tick => s

/-! ## Time -/

/-- Lets go of what is out of date. -/
def expire (a : Agent) (now : Time) (s : State) : State :=
  let old := s.known.filter fun k =>
    (((a.find k.fact).bind fun f => f.lasts).map fun d => decide (k.since + d < now)).getD false
  if old.isEmpty then s else { s with known := forgetAll s.known (old.map fun k => k.fact) }

/-- Stops waiting for what takes too long. -/
def overdue (a : Agent) (now : Time) (s : State) : State :=
  let late := s.runs.filter fun r => !r.late && r.since + a.pace.limit ≤ now
  let s := if late.isEmpty then s
    else
      { s with
        runs := s.runs.map fun r =>
          if r.since + a.pace.limit ≤ now then { r with late := true } else r
        failures := s.failures ++ (late.filter fun r => !r.aside).map fun r =>
          r.failed "it took too long" true
        news := true }
  match s.thought with
  | some t => if t.since + a.pace.limit ≤ now then onLost a t.id s else s
  | none => s

/-- Application code that the conversation is waiting for. -/
def pending (a : Agent) (s : State) : Bool :=
  let way := focus a s
  s.runs.any fun r => !r.late && (r.aside || a.isAct r.fact || way.any fun x => x == .busy r.fact)

/-- It is time to break the silence. -/
def filler (a : Agent) (s : State) : State :=
  let s := { s with owed := none }
  let untold := s.runs.find? fun r =>
    !r.told && !r.late && !r.aside
      && ((a.find r.fact).map fun f => !(fill (waitLine f) r.inputs).isEmpty).getD false
  match untold with
  | some r => tellWait a r s
  | none =>
    let text := ((a.fillers.drop (s.fillers % a.fillers.length)).head?).getD ""
    { utter text none [] s with fillers := s.fillers + 1 }

/-- Nobody has said anything for a while: the model checks in, or says goodbye. -/
def nudge (a : Agent) (now : Time) (s : State) : State :=
  think a now none
    { s with
      quiet := none
      lull := true
      nudged := s.nudged + 1
      leaving := a.pace.nudges ≤ s.nudged }

/-- Nobody is talking and there is nothing to do. -/
def idle (a : Agent) (now : Time) (s : State) : State :=
  if s.leaving then { s with over := true, out := s.out ++ [.leave] }
  else if s.owed.isSome then
    { utter a.fallback none [] s with owed := none, unread := false }
  else if a.pace.quiet == 0 then s
  else
    match s.quiet with
    | none =>
      { s with quiet := some (now + (if s.patient then 4 * a.pace.quiet else a.pace.quiet)) }
    | some due => if due ≤ now then nudge a now s else s

/-- Watches the silence. -/
def watch (a : Agent) (now : Time) (s : State) : State :=
  if s.person || audible s then s
  else if s.thought.isSome || pending a s then
    match s.owed with
    | none => { s with owed := some (now + a.pace.again) }
    | some due => if due ≤ now then filler a s else s
  else if asking a s then idle a now { s with owed := none }
  else idle a now s

/-- The earliest moment at which something has to happen. -/
def alarm (a : Agent) (s : State) : Option Time :=
  (s.owed.toList ++ s.quiet.toList
    ++ (s.runs.filter fun r => !r.late).map (fun r => r.since + a.pace.limit)
    ++ s.thought.toList.map fun t => t.since + a.pace.limit).foldl
      (fun soonest t => some (min t (soonest.getD t))) none

/-- It is time to ask the model. It is not asked while lookups are still coming in, unless the
person has said something meanwhile. -/
def curious (a : Agent) (s : State) : Bool :=
  s.news && s.thought.isNone && !s.person && (s.unread || (!asking a s && !pending a s))

/-- They are owed an answer, and none is coming. -/
def forgotten (a : Agent) (s : State) : Bool :=
  s.owed.isSome && !s.news && s.thought.isNone && !s.person && !audible s && !asking a s
    && !pending a s && !s.leaving && s.extra < 2

def rest (a : Agent) (now : Time) (s : State) : State :=
  let s := if forgotten a s then { s with news := true, extra := s.extra + 1 } else s
  let s := if curious a s then think a now none s else s
  let s := watch a now s
  if s.over then s
  else (alarm a s).map (fun t => { s with out := s.out ++ [.wake t] }) |>.getD s

/-! ## The whole step -/

def step (a : Agent) (now : Time) (e : Event) (s : State) : State :=
  let s := { s with out := [] }
  if s.over then
    match e with
    | .ran id outcome => onRan a now id outcome s
    | _ => s
  else
    let s := overdue a now (absorb a now e (expire a now s))
    if s.over then s
    else rest a now (drive a now (2 * a.facts.length + s.receipts.length + s.wants.length + 4) s)

end Penny
