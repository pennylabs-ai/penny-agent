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
  /-- All that there is of this so far has been played or shown. -/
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
  /-- The model did not answer. It may have `declined` to: then it is no use asking the same again. -/
  | lost (call : Nat) (declined : Bool)
  | ran (run : Nat) (outcome : Outcome)
  /-- The application supplies a `given` fact, or takes it back. -/
  | told (fact : String) (value : Option Value)
  /-- The person is gone. Nothing is started any more; what is under way may finish. -/
  | gone
  | tick
deriving Repr, DecidableEq

/-! ## Talking -/

/-- Something of ours is still being played. -/
def audible (s : State) : Bool :=
  s.talk.any fun t => t.hearing == .saying

/-- We have asked for a yes, so it is their turn. -/
def asking (a : Agent) (s : State) : Bool :=
  s.question.isSome
    || s.talk.any fun t => t.hearing == .saying && (t.line.map a.isConfirm).getD false

/-- Says exact words. Never while the person is talking. What we asked before is no longer open: a
"yes" could now be meant for this. -/
def utter (t : Turn) (s : State) : State :=
  if s.person || t.text.isEmpty then s else
  { s with
    nextId := s.nextId + 1
    talk := s.talk ++ [{ t with id := s.nextId, who := .agent, hearing := .saying }]
    question := none
    owed := none
    unanswered := false
    quiet := none
    out := s.out ++ [.say s.nextId t.text, .close s.nextId] }

/-- Passes on words of the model. Never while the person is talking. If we have said something else
since its last words, such as a filler, its turn moves behind that: `talk` is in the order in which
things are played. -/
def voice (id : Nat) (text : String) (s : State) : State :=
  if s.person || text.isEmpty then s else
  let before := ((s.talk.find? fun t => t.isOf id).map fun t => t.text).getD ""
  { s with
    talk := (s.talk.filter fun t => !t.isOf id)
      ++ [{ id := id, text := before ++ text, hearing := .saying, own := true }]
    question := none
    owed := none
    unanswered := false
    quiet := none
    out := s.out ++ [.say id text] }

/-- Abandons the model call. If nothing came of it yet, there is still something to respond to. -/
def abandon (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    { s with
      thought := none
      news := s.news || !t.noted || t.held || t.due
      due := s.due || t.due
      out := s.out ++ [.forget t.id] }

/-- A reply that is still being read belongs to its question, even if we have said something since. -/
def reopen (s : State) : State :=
  match s.thought.bind fun t => t.question with
  | none => s
  | some q => { s with question := some q }

/-- Told to a model that says goodbye too early. -/
def tooEarly : String :=
  "You note bye, but they still want something that is not done. If they are leaving without it, say nothing at all, and note bye once more. Only if they take it for done, or are waiting for it, go on with it and leave out bye."

/-- Goes back to before the model call: whatever they have said still wants an answer, and whatever
they were asked is still open. If it was asked whether they are really leaving, the next one is. -/
def dropThought (s : State) : State :=
  let left := (s.thought.map fun t => t.parting && (!t.noted || t.held)).getD false
  let s := abandon (reopen s)
  if left then { s with refused := s.refused ++ [tooEarly] } else s

def handOff (reason : String) (s : State) : State :=
  let s := abandon s
  { s with over := true, out := s.out ++ [.handoff reason] }

def refuse (why : String) (s : State) : State :=
  { s with refused := s.refused ++ [why] }

/-! ## Yes and no -/

/-- The person agreed to exactly the values in `q`. If any of them has changed since, it is no
agreement to anything we would do now, and the engine will ask again. One that is merely out of date
is looked up again first, and the yes counts if it comes back the same. -/
def grant (a : Agent) (now : Time) (trust : Trust) (q : Question) (s : State) : State :=
  -- They have answered, so if we need to ask again for the next one, the count starts afresh.
  let s :=
    { s with
      question := none, agreed := some q.fact, asked := s.asked.filter fun x => x.fact != q.fact }
  match a.find q.fact with
  | none => s
  | some f =>
    if f.confirms && undisturbed q.inputs s.known then
      { s with
        known := learn s.known
          { fact := f.name, value := { data := "true", text := "yes" }, trust := trust,
            inputs := q.inputs, since := now } }
    else s

/-- Leaves what they will not say yes to. It is taken up again when they ask for it. -/
def shelve (a : Agent) (s : State) : State :=
  { s with wants := s.wants.filter fun w => (refused a s w).isEmpty }

/-- As long as we have not understood what they said, it is too early for that: the yes may be on its
way, or other values, for which the question is a new one. -/
def giveUp (a : Agent) (s : State) : State :=
  if s.unread then s else shelve a s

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

/-- They said the same again after it had failed, so it may be tried once more. That the model notes
the same again is no reason: it would go round in circles. -/
def insist (fact : String) (s : State) : State :=
  { s with
    failures := s.failures.map fun x =>
      if x.id < s.latest && x.inputs.any fun i => i.fact == fact then { x with again := true }
      else x }

/-- They have given another value, so how they answered questions about the last one is history. They
may come back to it, and then they mean it. -/
def reconsider (fact : String) (s : State) : State :=
  { s with
    asked := s.asked.filter fun q => !q.isAbout fact
    declined := s.declined.filter fun q => !q.isAbout fact }

/-- They have named something else just now, and it is too early to take it down. What they said before
must not count again, even if everything that it belonged to comes back the same. -/
def supplant (f : Fact) (text : String) (s : State) : State :=
  if s.known.any fun k => k.fact == f.name && k.value.text != text then
    { s with known := retire s.known [f.name] }
  else s

/-- They want it tried once more, just as it was. -/
def retry (a : Agent) (want : String) (s : State) : State :=
  let stopped := (plan a s want).filterMap fun t =>
    match t with
    | .fix fact _ => some fact
    | _ => none
  { s with
    failures := s.failures.map fun x =>
      if x.id < s.latest && stopped.contains x.fact then { x with again := true } else x }

/-- Records what the model noted. Only `fresh` words can change something we already know. -/
def keep (now : Time) (f : Fact) (value : Value) (trust : Trust) (fresh : Bool) (s : State) :
    State :=
  let old := look s.known f.name
  if (old.map fun k => k.value.data == value.data).getD false then
    if fresh then insist f.name s else s
  else if old.isSome && !fresh then
    refuse ("That is too old to change " ++ f.name ++ ". Quote what they have said since, or ask them.") s
  else if f.ready s.known then
    let s := { s with
      known := learn s.known
        { fact := f.name, value := value, trust := trust, inputs := f.gather s.known,
          since := now, turn := s.nextId } }
    if fresh then reconsider f.name s else s
  else refuse ("It is too early for " ++ f.name ++ ".") (if fresh then supplant f value.text s else s)

/-- From which turn on their words are good for `value`: from their latest, or, if it is to replace
something, from the first that they said after that had been noted. People are often asked back before
a correction is taken down. -/
def freshFrom (f : Fact) (value : Value) (s : State) : Nat :=
  match look s.known f.name with
  | some k => if k.value.data == value.data then s.latest else min s.latest k.turn
  | none => s.latest

/-- What the person said has to be quoted. Unless `old` words will do, it has to be quoted from what
they said last. A wrong quote for what we know already does no harm. -/
def keepSaid (now : Time) (f : Fact) (value : Value) (quote : String) (old : Bool) (s : State) :
    State :=
  let fresh := quoted s.talk (freshFrom f value s) quote
  if fresh || (old && quoted s.talk 0 quote) then keep now f value .heard fresh s
  else if ((look s.known f.name).map fun k => k.value.data == value.data).getD false then s
  else if quoted s.talk 0 quote then
    refuse ("\"" ++ quote ++ "\" is too old for " ++ f.name ++ ". They have to say it again.") s
  else if quote.isEmpty then refuse ("The quote for " ++ f.name ++ " is missing. Copy what they said for it.") s
  else refuse ("They did not say \"" ++ quote ++ "\" for " ++ f.name ++ ".") s

/-- Old words are good for `value`. They must not bring back what does not last, nor what has been used,
nor an answer that belonged to something else: another problem needs another solution. -/
def oldWillDo (f : Fact) (value : Value) (s : State) : Bool :=
  f.lasts.isNone && !f.lapsed s.known && !f.used value s

def takeNote (now : Time) (f : Fact) (n : Note) (s : State) : State :=
  match f.how with
  | .infer => keep now f { n.value with items := [] } .assumed true s
  | .ask => keepSaid now f { n.value with items := [] } n.quote (oldWillDo f n.value s) s
  | .pick list =>
    match look s.known list with
    -- Nothing is on offer yet, so this is only a first hint of what they want instead of what they
    -- picked before.
    | none =>
      let first := ((s.known.find? fun k => k.fact == f.name).map fun k => min s.latest k.turn).getD s.latest
      if quoted s.talk first n.quote then supplant f n.value.text s else s
    | some k =>
      match k.value.items.find? fun i => i.text == n.value.text with
      | none => refuse (n.value.text ++ " is not one of the choices for " ++ f.name ++ ". Copy one as it is listed.") s
      | some item => keepSaid now f item.value n.quote (oldWillDo f item.value s) s
  | _ => refuse ("You cannot note " ++ f.name ++ ".") s

/-- In the order of the configuration, so that it does not matter in which order they were noted. -/
def takeAll (a : Agent) (now : Time) (notes : List Note) (s : State) : State :=
  a.facts.foldl (fun s f =>
    match notes.find? fun n => n.fact == f.name with
    | some n => takeNote now f n s
    | none => s) s

/-! ## Starting work -/

/-- The only place that starts application code. What it is handed has to meet every need by itself. -/
def launch (a : Agent) (now : Time) (f : Fact) (known : List Known) (aside : Bool) (s : State) :
    State :=
  let inputs := agreed a known (f.gather known)
  if !f.metBy inputs then s else
  { s with
    nextId := s.nextId + 1
    runs := s.runs ++ [{ id := s.nextId, fact := f.name, inputs := inputs,
                         roots := rootsOf a known a.depth inputs, since := now, aside := aside }]
    -- A yes is good for one piece of work.
    known := if f.acts then
        forget s.known ((inputs.filter fun i => a.isConfirm i.fact).map fun i => i.fact)
      else s.known
    -- When it is done, there will be news again, unless it works quietly in the background.
    news := s.news && (!f.acts || a.always.contains f.name)
    out := s.out ++ [.run s.nextId f.name inputs] }

/-- Tells the person what we are waiting for. -/
def tellWait (a : Agent) (r : Run) (s : State) : State :=
  match (a.find r.fact).bind fun f => f.work with
  | none => s
  | some w =>
    let s := utter { text := fill w.wait r.inputs } s
    { s with runs := s.runs.map fun x => if x.id == r.id then { x with told := true } else x }

/-- Nothing has been said since they spoke. -/
def silent (s : State) : Bool :=
  (s.talk.getLast?.map fun t => t.who == .person).getD false

/-- Work that changes something is announced at once: they have just told us to do it. -/
def start (a : Agent) (now : Time) (f : Fact) (s : State) : State :=
  let s := launch a now f s.known false s
  match s.runs.getLast? with
  | some r => if f.acts && silent s && r.fact == f.name then tellWait a r s else s
  | none => s

/-- The same has been tried since they last spoke, or is being tried. -/
def tried (f : Fact) (inputs : List Input) (s : State) : Bool :=
  (s.asides.any fun x => x.fact == f.name && x.inputs == inputs)
    || s.runs.any fun r => r.aside && !r.late && r.fact == f.name && r.inputs == inputs

/-- A lookup with other values. Nothing that we know changes, so whatever they have said will do, and
not only their latest words. A secret one cannot be tried out: that it works at all would give away too
much. -/
def suppose (a : Agent) (now : Time) (s : State) (x : Suppose) : State :=
  match a.find x.fact with
  | none => refuse ("There is no " ++ x.fact ++ ".") s
  | some f =>
    match f.work with
    | none => refuse ("Only a lookup can be tried out, not " ++ f.name ++ ".") s
    | some w =>
      if w.act || f.secret then refuse (f.name ++ " cannot be tried out.") s
      else if w.limitOfTries ≤ attempts f w true s then
        refuse (f.name ++ " has been tried too often.") s
      else
        let supposed := takeAll a now x.given { s with latest := 0, refused := [] }
        let other := supposed.known
        -- Without a value that they named, it would be an answer to something else.
        if !supposed.refused.isEmpty then { s with refused := s.refused ++ supposed.refused }
        else if tried f (agreed a other (f.gather other)) s then s
        else if f.ready other then launch a now f other true s
        else refuse ("There is not enough to look up " ++ f.name ++ " yet.") s

/-! ## Moves that need no model -/

inductive Move
  | start (fact : String)
  | tell (fact : String)
  /-- Report finished work. -/
  | report (news : Turn)
  /-- They have what they wanted. -/
  | close (want : String)
deriving Repr, DecidableEq

/-- The model is not in the middle of saying something. -/
def settled (s : State) : Bool :=
  (s.thought.map fun t => !t.held && (t.noted || t.muted)).getD true

/-- Whatever keeps us from being heard, saying it yet again does not help. We wait until they say
something. -/
def unheard (s : State) : Bool :=
  3 ≤ s.missed

/-- We may put in a word. -/
def free (a : Agent) (s : State) : Bool :=
  !s.person && !asking a s && settled s && !unheard s

/-- Now is not the time to ask for a yes: they are waiting for an answer, or want a moment, or are
about to leave, or have just been asked back about something that is still the same, or for something
that is still missing. Two questions in one breath get one answer. -/
def untimely (s : State) : Bool :=
  s.due || (s.thought.map fun t => t.due).getD false || s.patient || s.leaving
    || (s.recheck.any fun i => current [i] s.known)
    || (s.sought.any fun x => (look s.known x).isNone)
    || s.runs.any fun r => r.aside && !r.late

/-- Something is being done for them that will put out of date what this question is about, so it has to
wait. Work that may take longer than usual is not waited for. -/
def unsettled (a : Agent) (fact : String) (s : State) : Bool :=
  s.runs.any fun r => !r.late && !a.always.contains r.fact
    && (((a.find r.fact).bind fun f => f.work).map fun w =>
      w.act && decide (w.limit.getD a.pace.limit ≤ a.pace.limit)
        && (w.outdates a).any fun x => a.leads a.depth fact x).getD false

/-- They have agreed to it with their latest words: a yes does not outlive what they say next. -/
def agreedTo (a : Agent) (fact : String) (s : State) : Bool :=
  ((a.find fact).map fun f =>
    (f.gather s.known).any fun i => a.isConfirm i.fact).getD false

/-- Turns the next thing to do into a move, if now is the time for it. While there are words of the
person that we have not understood, no yes is asked for, and nothing is changed but what they have
just agreed to. -/
def Todo.move (a : Agent) (s : State) (t : Todo) : Option Move :=
  match t with
  | .start fact =>
    if !a.isAct fact || (free a s && (!s.unread || agreedTo a fact s)) then some (.start fact) else none
  | .tell fact =>
    if free a s && !(a.isConfirm fact && (s.unread || untimely s || unsettled a fact s)) then some (.tell fact) else none
  | _ => none

/-- Everything the engine should work on: standing orders first, then what the person wants most,
then whatever is ready to be done for their other wants. -/
def agenda (a : Agent) (s : State) : List Todo :=
  (a.always.flatMap fun w => plan a s w) ++ focus a s
    ++ (s.wants.flatMap fun w => plan a s w).filter Todo.isStart

def nextMove (a : Agent) (s : State) : Option Move :=
  match s.wants.find? fun w => ((a.find w).map fun f => f.holds s).getD true with
  | some w => some (.close w)
  | none =>
    match if free a s then s.receipts.head? else none with
    | some news => some (.report news)
    | none => (agenda a s).findSome? fun t => t.move a s

/-- Says a line of the configuration. -/
def tell (a : Agent) (f : Fact) (line : Line) (s : State) : State :=
  if !f.ready s.known then s else
  let inputs := f.gather s.known
  let s := utter
    { text := fill line inputs, line := some f.name, inputs := inputs
      roots := rootsOf a s.known a.depth inputs, core := fill (gist line) inputs }
    s
  -- A question of ours is an answer to what they said.
  if f.confirms then { s with news := false } else s

def perform (a : Agent) (now : Time) (m : Move) (s : State) : State :=
  match m with
  | .start fact => ((a.find fact).map fun f => start a now f s).getD s
  | .tell fact =>
    match a.find fact with
    | none => s
    | some f =>
      match f.how with
      | .say line => tell a f line s
      | .confirm line _ => tell a f line s
      | _ => s
  | .report news =>
    { utter { text := news.text, core := news.core, receipt := true } s with
      receipts := s.receipts.drop 1 }
  | .close want =>
    { s with wants := s.wants.filter fun w => w != want, news := true, due := true }

/-- Does everything that can be done without a model. -/
def drive (a : Agent) (now : Time) : Nat → State → State
  | 0, s => s
  | fuel + 1, s =>
    match nextMove a s with
    | some m => drive a now fuel (perform a now m s)
    | none => s

/-! ## The model's words and notes -/

/-- They ask again for something that is still on the list: to have it done first, or tried again, or
asked again. If it is being done just now, they want it once more, and we ask for another yes when it is
done. What needs no yes is not repeated on the word of a model. -/
def urge (a : Agent) (f : Fact) (s : State) : State :=
  if f.acts && running f s then
    if f.needed.any a.isConfirm then
      { s with runs := s.runs.map fun r => if r.fact == f.name then { r with again := true } else r }
    else refuse (f.name ++ " is being done already.") s
  else
    let left := refused a s f.name
    retry a f.name
      { s with
        wants := f.name :: s.wants.filter fun x => x != f.name
        asked := s.asked.filter fun q => !left.contains q.fact }

/-- It was done last with the very values that we have now. -/
def Fact.repeats (f : Fact) (s : State) : Bool :=
  match s.deeds.reverse.find? fun d => d.fact == f.name with
  | some d => undisturbed d.inputs s.known
  | none => true

/-- They ask for something. If we had given up on it, we take it up again; if it has been done, they
want it once more. If they have said nothing `new`, that is only the word of the model, and what it knew
that they want (`shown`) means nothing at all. -/
def want (a : Agent) (shown : List String) (new : Bool) (w : String) (s : State) : State :=
  match if a.can.contains w then a.find w else none with
  | none => refuse ("They cannot ask for " ++ w ++ ".") s
  | some f =>
    if shown.contains w && !new then s
    else if shown.contains w && s.wants.contains w then urge a f s
    else if f.holds s && !f.acts then s
    else if !new && !(refused a s w).isEmpty then s
    else if !new && ((look s.known w).map fun k => current k.inputs s.known).getD false then
      refuse (w ++ " is done already. Leave it, or ask them first if they want it once more.") s
    else if f.holds s && !(f.needed.any a.isConfirm) && f.repeats s then
      refuse (w ++ " is done already, with the same values.") s
    else
      let s := { s with known := forget s.known [w], wants := w :: s.wants.filter fun x => x != w }
      let left := refused a s w ++ f.needed
      retry a w
        { s with
          asked := s.asked.filter fun q => !left.contains q.fact
          declined := s.declined.filter fun q => !left.contains q.fact }

/-- What they have just agreed to is still done before somebody else takes over. -/
def honour (a : Agent) (now : Time) (s : State) : State :=
  ((agenda a s).findSome? fun t =>
    match t with
    | .start fact => if agreedTo a fact s then some (perform a now (.start fact) s) else none
    | _ => none).getD s

/-- They have heard words of the model since they spoke. -/
def spoke (s : State) : Bool :=
  (s.talk.reverse.takeWhile fun x => x.who == .agent).any fun x => x.own

/-- What the model asks back about, as it was before its note. They have to have heard words of its own.
What only the application can supply is no matter of yes or no. -/
def askedBack (a : Agent) (before : List Known) (notes : Notes) (s : State) : List Input :=
  if !spoke s then [] else
  notes.asked.filterMap fun fact =>
    if ((a.find fact).map fun f => f.supplied).getD true then none else
    (look before fact).map fun k => { fact := fact, value := k.value, trust := k.trust }

/-- Takes note of what it asks back about. It can put off our question like that three times in a row, and
as long as they say nothing `new`, that is still the same time. -/
def hold (new : Bool) (back : List Input) (s : State) : State :=
  if back.isEmpty then { s with rechecks := if new then 0 else s.rechecks }
  else if !new && !s.recheck.isEmpty then { s with recheck := back }
  else if s.rechecks < 3 then { s with recheck := back, rechecks := s.rechecks + 1 }
  else s

/-- Takes note of what it asks for that is not there yet. This needs no limit: without it we get no further
in any case. -/
def seek (a : Agent) (notes : Notes) (s : State) : State :=
  if spoke s then { s with sought := (missing a s).filter fun x => notes.asked.contains x } else s

/-- It is picked from a list that is not there yet. -/
def early (a : Agent) (s : State) (fact : String) : Bool :=
  match a.find fact with
  | none => false
  | some f =>
    match f.how with
    | .pick list => (look s.known list).isNone && !f.secret
    | _ => false

/-- The hints that we have now. What they have picked needs none any more. -/
def hinted (a : Agent) (notes : List Note) (s : State) : List Note :=
  let new := notes.filter fun n => early a s n.fact && quoted s.talk s.latest n.quote
  (s.hints.filter fun h => (look s.known h.fact).isNone && !new.any fun n => n.fact == h.fact) ++ new

/-- They have just said yes to a question about this want, which the model knew of. If something about it
did not work out, then noting it means more than that yes. -/
def consented (a : Agent) (shown : List String) (s : State) (w : String) : Bool :=
  shown.contains w && (s.agreed.map fun q => a.leads a.depth w q).getD false
    && !(plan a s w).any fun t => t.isFix

/-- They ask for something else while work is being done, so what they say now is about that. -/
def passOn (wants : List String) (s : State) : State :=
  if wants.isEmpty then s
  else
    { s with runs := s.runs.map fun r => if wants.contains r.fact then r else { r with past := true } }

/-- What a note tells about the way that they are on, the clearest first. The model asks for what it was
told is missing in any case. If it asks for something else, then because of what they have just said. -/
def Notes.named (notes : Notes) (t : Thought) : List String :=
  (notes.asked.filter fun x => !t.shown.contains x) ++ (notes.facts.map fun n => n.fact)
    ++ notes.asked.filter fun x => t.shown.contains x

/-- This line has been put to them with the values that we have now, even if they talked over it. -/
def wasPut (a : Agent) (s : State) (fact : String) : Bool :=
  (s.asked.any fun q => q.fact == fact && current (lasting a q.roots) s.known)
    || s.talk.any fun t => t.line == some fact && t.hearing == .cut && current (lasting a t.roots) s.known

/-- For what we are working on, their yes is still missing. We are on our way to asking for it, and have not
yet, and need nothing else from them. -/
def ahead (a : Agent) (s : State) : Bool :=
  let way := focus a s
  let next := (s.wants.find? fun w => !(plan a s w).any Todo.isStuck).bind fun w => a.find w
  (next.map fun f => f.needed.any a.isConfirm).getD false
    && !(way.any fun t =>
      match t with
      | .ask _ => true
      | .outside _ => true
      | .fix _ _ => true
      | _ => false)
    && way.any fun t =>
      match t with
      | .tell fact => !wasPut a s fact
      | .start fact => !a.isAct fact
      | .busy fact => !a.isAct fact && !a.isConfirm fact
      | _ => false

/-- It waits for them, or for something that they may have to do. -/
def waits (a : Agent) (s : State) (w : String) : Bool :=
  (plan a s w).any fun t =>
    match t with
    | .ask _ => true
    | .outside _ => true
    | .fix _ _ => true
    | .tell fact => a.isConfirm fact
    | .busy fact => a.isConfirm fact
    | _ => false

/-- The model says that they are leaving. That can only come of something they said: `new` words, or those
that it was `asked` about once more. It may also have taken for done what was not. So we do not hang up while
we are on our way to a question that they have never heard. If they have heard it, or if anything else is
missing, the model is asked once whether they really mean to go. -/
def part (a : Agent) (notes : Notes) (new asked : Bool) (s : State) : State :=
  if !notes.bye || !(new || asked) || ahead a s then s
  else if new && s.wants.any (waits a s) then refuse tooEarly s
  else { s with leaving := true }

def takeNotes (a : Agent) (now : Time) (t : Thought) (notes : Notes) (s : State) : State :=
  let new := s.unread
  let before := s.known
  let named := notes.named t
  let s :=
    { s with
      unread := false
      refused := s.refused ++ notes.faults
      leaning := named ++ s.leaning.filter fun x => !named.contains x
      -- What is there from now on may have come from them.
      lacked := arrived a s }
  -- A yes to something that they want is no new wish for it.
  let agreed := notes.want.filter (consented a t.wants s)
  -- What they said yes to is done first, with the values that it was about.
  let s := if s.agreed.isNone then s else honour a now s
  let s := takeAll a now notes.facts s
  -- The first is to end up on top.
  let s := (notes.want.filter fun w => !agreed.contains w).reverse.foldl (fun s w => want a t.wants new w s) s
  let s := passOn notes.want s
  let s := notes.suppose.foldl (suppose a now) s
  let s := hold new (askedBack a before notes s) s
  let s := seek a notes s
  let s :=
    { s with
      wants := s.wants.filter fun w => !notes.drop.contains w
      hints := hinted a notes.facts s
      patient := s.patient || notes.wait }
  let s := part a notes new t.parting s
  if notes.human && a.human then handOff "they need a person" s
  -- It may be about the very value that we would ask a yes for, so it is put right first.
  else if !s.refused.isEmpty && s.extra < 2 then
    { s with news := true, due := true, extra := s.extra + 1 }
  else s

/-- Its words are complete, and what the person said has been dealt with. It may only settle what it
was shown and what no other turn is telling them just now, and nothing if it was not spoken to the end. -/
def endThought (t : Thought) (s : State) : State :=
  { s with
    thought := none
    lost := 0
    unread := false
    news := s.news || (t.muted && t.due)
    due := s.due || (t.muted && t.due)
    asides := s.asides.map fun x =>
      if !t.muted && t.asides.contains x.text && !x.telling s then { x with turn := some t.id } else x
    out := if s.talk.any fun x => x.id == t.id then s.out ++ [.close t.id] else s.out }

/-- The model call is over. It gets another turn if there is something to ask for and it did not:
because it could not know, or because it answered them without a note. The same if they want something
new that cannot be had, because until now it could not know that either. -/
def wrapUp (a : Agent) (t : Thought) (s : State) : State :=
  let forgetful := s.unread && !t.noted
  let s := endThought t s
  let gaps := missing a s
  let hanging := !gaps.isEmpty && !s.patient && !s.leaving && !t.muted
    && !(gaps.any fun x => t.asked.contains x)
    && (forgetful || !(gaps.any fun x => t.shown.contains x))
  let vain := s.wants.any fun w => !t.wants.contains w && (plan a s w).any Todo.isStuck
  if (hanging || vain) && !s.news && s.extra < 2 then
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
    let next : Thought :=
      { t with question := none, words := "", muted := t.muted || t.reading == some .yes }
    let s := { s with thought := some next }
    let s := if next.muted then s else voice next.id t.words s
    let s := (t.notes.map fun notes => takeNotes a now next notes s).getD s
    let s := { s with thought := s.thought.map fun t => { t with notes := none } }
    if next.finished && s.thought.isSome then wrapUp a next s else s

def onSpoke (call : Nat) (text : String) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.noted || t.muted then s
    else if t.held then { s with thought := some { t with words := t.words ++ text } }
    else voice t.id text s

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
        { s with thought := some { t with noted := true, notes := some notes, asked := notes.asked } }

def onThought (a : Agent) (now : Time) (call : Nat) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call then s
    else proceed a now { s with thought := some { t with finished := true } }

/-- Asks the model. If their words may answer a question of ours, that is read by itself. What they
have said no to is not shown as something they want, so that it can be noted if they do after all. If
the application has brought what was lacking, that may be what they needed a moment for, or were asked
about, so it is for this call to say whether that is still open. -/
def think (a : Agent) (now : Time) (guess : Option String) (draft : String) (s : State) : State :=
  let question := answered a s
  let shown := shelve a s
  let come := arrived a s
  { s with
    nextId := s.nextId + 1
    thought := some
      { id := s.nextId, since := now, guess := guess, draft := draft, question := question
        shown := missing a shown, wants := shown.wants, due := s.due, parting := s.refused.contains tooEarly
        asides := (s.asides.filter fun x => !x.told s).map fun x => x.text }
    calls := if come.isEmpty then s.calls + 1 else 1
    patient := s.patient && come.isEmpty
    recheck := s.recheck.filter fun i => !s.wants.any fun w =>
      a.leads a.depth w i.fact && come.any (a.leads a.depth w)
    lacked := []
    news := false
    due := false
    lull := false
    refused := []
    out := s.out ++ [.think s.nextId (brief a shown) (question.map fun q => q.exchange s)] }

/-! ## Taking events in -/

/-- Nothing of ours came after this turn. -/
def isLast (turn : Nat) (s : State) : Bool :=
  ((s.talk.filter fun x => x.who == .agent).getLast?.map fun x => x.id == turn).getD false

/-- Adds the person's words to the conversation. If they had not seen our question when they began,
or have heard something else since, these words are not an answer to it. -/
def hear (text plain : String) (seen : Option Nat) (s : State) : State :=
  { s with
    latest := if s.unread then s.latest else s.nextId
    unread := true
    nextId := s.nextId + 1
    talk := s.talk ++ [{ id := s.nextId, who := .person, text := text, plain := plain, seen := seen }]
    question := s.question.bind fun q =>
      if q.turn ≤ seen.getD q.turn && isLast q.turn s then some q else none }

/-- A new turn for the person starts the count of everything afresh. A yes that has not been used
until now is no longer good. -/
def fresh (a : Agent) (now : Time) (s : State) : State :=
  { s with
    known := s.known.filter fun k => !a.isConfirm k.fact
    person := false
    owed := some (now + a.pace.first)
    unanswered := true
    quiet := none
    fillers := 0
    missed := 0
    nudged := 0
    lull := false
    refused := []
    extra := 0
    calls := 0
    asides := s.asides.filter fun x => !x.told s
    patient := false
    sought := []
    recheck := []
    lacked := []
    agreed := none
    leaving := false }

/-- What these turns were to tell them has not been heard. A model call that is at work was shown it as
if it were being told, so that it does not mention it does not mean that there is no need to. -/
def untold (turns : List Nat) (s : State) : State :=
  let lost := s.asides.filter fun x => turns.any fun id => x.turn == some id
  { s with
    asides := s.asides.map fun x =>
      if turns.any fun id => x.turn == some id then { x with turn := none } else x
    thought := s.thought.map fun r =>
      { r with asides := r.asides.filter fun text => !lost.any fun x => x.text == text } }

/-- Takes back whatever is still waiting to be said, and what a model call would add to that. It comes
again by itself. That it was not heard is noted at once and not when the voice says so, or else the
model would think that it was. -/
def withdraw (s : State) : State :=
  let left := s.talk.filter fun t => t.hearing == .saying
  untold (left.map fun t => t.id)
    { s with
      thought := s.thought.map fun r =>
        { r with muted := r.muted || left.any fun t => t.isOf r.id }
      talk := s.talk.filter fun t => t.hearing != .saying
      receipts := s.receipts ++ left.filter fun t => t.receipt
      out := s.out ++ [.hush] }

/-- We were cut off in turn `t`, and it turns out that they did not want to say anything. The model
goes on from there. If these were its own words, no yes is asked for before that, and whatever is
waiting to be said after them is taken back. -/
def resume (a : Agent) (now : Time) (t : Option Turn) (s : State) : State :=
  let own := (t.map fun t => t.own).getD false
  if t.isSome && (s.news || s.extra < 2) then
    let s := if own && audible s then withdraw s else s
    { s with
      news := true
      due := s.due || own
      extra := if s.news then s.extra else s.extra + 1
      owed := some (now + a.pace.first) }
  else if s.news then { s with owed := some (now + a.pace.first) }
  else s

/-- It was only noise. -/
def onNoise (a : Agent) (now : Time) (s : State) : State :=
  let guessed := (s.thought.map fun t => t.guess.isSome).getD false
  let s := if guessed then dropThought s else s
  let last := s.talk.getLast?.bind fun t =>
    if t.who == .agent && t.hearing == .cut then some t else none
  resume a now last { s with person := false }

/-- What was prepared for a guess is good for what they said in the end. If it is about a yes, not
even a comma may be different. -/
def Thought.fits (t : Thought) (text plain : String) (question : Option Question) : Bool :=
  t.guess == some plain
    && (t.question.map fun q => q.turn) == (question.map fun q => q.turn)
    && (t.question.isNone || t.draft == text)

/-- They had indeed finished, so what was prepared is good. Otherwise it is thrown away. -/
def onSaid (a : Agent) (now : Time) (text plain : String) (seen : Option Nat) (s : State) : State :=
  if plain.isEmpty then onNoise a now s else
  let next := hear text plain seen (fresh a now s)
  match s.thought with
  | some t =>
    if t.fits text plain (answered a next) && !s.news then
      proceed a now { next with thought := some { t with guess := none } }
    else { abandon next with news := true }
  | none => { next with news := true }

/-- Starts on an answer before it is certain that they have finished. Nothing comes of it until it
is: its words and its notes are kept back. -/
def onMaybe (a : Agent) (now : Time) (text plain : String) (s : State) : State :=
  let s := { s with person := true }
  let heard := hear text plain none s
  if plain.isEmpty || (s.thought.map fun t => t.fits text plain (answered a heard)).getD false then s
  else
    let s := dropThought s
    let next := think a now (some plain) text (hear text plain none s)
    { next with talk := s.talk, question := s.question, unread := s.unread, latest := s.latest }

/-- A button leaves nothing to read. -/
def onPressed (a : Agent) (now : Time) (yes : Bool) (turn : Nat) (s : State) : State :=
  match s.question.bind fun q => if q.turn == turn then some q else none with
  | none => s
  | some q =>
    let s := abandon (hear (if yes then "[yes]" else "[no]") "" none (fresh a now s))
    if yes then { grant a now .verified q s with news := s.due, unread := false }
    else { shelve a (decline q s) with news := true }

/-- A question has got through. If they have answered it already, over our last words, that answer
is read now. -/
def ask (t : Turn) (f : Fact) (s : State) : State :=
  let q : Question :=
    { turn := t.id, text := t.text, fact := f.name, inputs := t.inputs, roots := t.roots }
  let s := { s with asked := s.asked ++ [q] }
  if !isLast t.id s then s
  else if q.replied s then { abandon s with question := some q, unread := true, news := true }
  else { s with question := some q }

/-- They have heard all of a line, or, if `all` is not set, the part that matters. The text of `t` is
what they heard. -/
def reached (a : Agent) (now : Time) (t : Turn) (all : Bool) (s : State) : State :=
  match t.line.bind a.find with
  | none => s
  | some f =>
    match f.how with
    | .confirm _ _ => ask t f s
    | .say _ =>
      if all && current t.inputs s.known then
        { s with
          known := learn s.known
            { fact := f.name, value := { data := "true", text := "told" }, trust := .verified,
              inputs := t.inputs, since := now } }
      else s
    | _ => s

/-- What we say never overlaps, so what came before it is over as well. -/
def onHeard (a : Agent) (now : Time) (id : Nat) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    let before := s.talk.takeWhile fun x => x.id != id
    reached a now t true
      { s with
        missed := 0
        talk := s.talk.map fun x =>
          if x.hearing == .saying && (x.id == id || before.any fun y => y.id == x.id) then
            { x with hearing := .heard }
          else x }

/-- We were interrupted, by them or by something else. If nobody spoke, then we could not be heard,
and that is counted, or else we might say the same thing for ever. What was still to come of a reply
that broke off is not said, because there would be a hole in it. -/
def onCut (a : Agent) (now : Time) (id : Nat) (text : String) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    let through := Text.has text t.core
    -- If they have spoken since, it was them after all, and we are only told of it late.
    let theirs := (s.talk.reverse.takeWhile fun x => x.id != id).any fun x => x.who == .person
    let s :=
      { s with
        receipts := if t.receipt && !through then s.receipts ++ [t] else s.receipts
        unanswered := s.unanswered || text.isEmpty
        talk :=
          if text.isEmpty then s.talk.filter fun x => !(x.id == id && x.hearing == .saying)
          else s.talk.map fun x =>
            if x.id == id && x.hearing == .saying then { x with hearing := .cut, text := text }
            else x }
    let s := untold [id] (if through then reached a now { t with text := text } false s else s)
    if s.person then
      -- An answer of which they have not heard a word is still due, even if they only cleared their throat.
      if t.own && text.isEmpty then { s with news := true, due := true } else s
    else
      let broke := (s.thought.map fun r => t.isOf r.id).getD false
      let s :=
        { s with
          missed := s.missed + 1
          thought := s.thought.map fun r => if broke then { r with muted := true } else r }
      if theirs then s
      else if s.unread && !broke then
        -- The model is at work on what they said, and was shown our words as if they had heard them all.
        if t.own then { dropThought s with news := true, due := true } else s
      else resume a now (some t) s

/-- Work that changed something is done. It stays done until the person gives or chooses other values for
it. That a lookup or the application now says something else is no reason to do it again: that may have
come of the work itself. They still want it only if they asked for it once more while it was being done,
or gave other values that were not for something else. What it was chosen from is out of date, and so is the choice, unless they have
chosen something else by now. -/
def finish (a : Agent) (now : Time) (f : Fact) (w : Work) (r : Run) (value : Value) (s : State) :
    State :=
  let theirs := (lasting a r.roots).filter fun i => !((a.find i.fact).map fun g => g.guessed).getD false
  let same := undisturbed theirs s.known && !r.again
  let over := same || (r.past && !r.again)
  let known := if same then
      learn s.known
        { fact := f.name, value := value, trust := .verified, inputs := theirs, since := now,
          firm := true }
    else s.known
  let old := w.outdates a
  let chosen := (a.facts.filter fun g =>
    old.any g.picksFrom && r.inputs.any fun i => i.fact == g.name
      && s.known.any fun k => k.fact == g.name && k.value.data == i.value.data).map fun g => g.name
  let all := r.inputs ++ [{ fact := f.name, value := value, trust := .verified }]
  -- What the application supplies is always up to date. It says so itself when it changes.
  let stale := old.filter fun x => !((a.find x).map fun g => g.supplied).getD false
  { s with
    known := retire known (stale ++ chosen)
    -- What is being looked up may already be out of date as well.
    runs := s.runs.filter fun x => x.aside || a.isAct x.fact || !old.contains x.fact
    deeds := s.deeds ++ [{ fact := f.name, inputs := r.inputs, value := value, since := now }]
    wants := if over then s.wants.filter fun w => w != f.name else s.wants
    receipts := if w.done.isEmpty then s.receipts else s.receipts ++
      [{ text := fill w.done all, core := fill (gist w.done) all, receipt := true }] }

/-- What a what-if came to, for the model. -/
def asideLine (a : Agent) (r : Run) (result : String) : String :=
  r.fact ++ " with "
    ++ ", ".intercalate ((r.inputs.filter fun i => !a.isSecret i.fact).map fun i => i.value.text)
    ++ ": " ++ result

/-- A lookup that is about something they said, and that is not only there for an act that goes on
quietly in the background. -/
def Run.about (r : Run) (a : Agent) : Bool :=
  !a.isAct r.fact && !a.quiet r.fact && r.inputs.any fun i => i.trust == .heard

/-- The conversation was waiting for this, or they should be told of it. Quiet work in the background
wakes nobody. -/
def matters (a : Agent) (s : State) (r : Run) : Bool :=
  r.aside || awaited a s r.fact || r.about a || (a.isAct r.fact && !a.always.contains r.fact)

def Run.failed (r : Run) (reason : String) (broke : Bool) : Failure :=
  { id := r.id, fact := r.fact, inputs := r.inputs, roots := r.roots, reason := reason,
    broke := broke, aside := r.aside }

/-- Keeps the result of a what-if until they have heard it. -/
def setAside (a : Agent) (r : Run) (result : String) (s : State) : State :=
  { s with
    due := true
    asides := (s.asides.filter fun x => !(x.fact == r.fact && x.inputs == r.inputs))
      ++ [{ fact := r.fact, inputs := r.inputs, text := asideLine a r result }] }

def onRan (a : Agent) (now : Time) (id : Nat) (outcome : Outcome) (s : State) : State :=
  match s.runs.find? fun r => r.id == id with
  | none => s
  | some r =>
    let s :=
      { s with
        news := s.news || matters a s r
        runs := s.runs.filter fun x => x.id != id
        failures := (s.failures.filter fun x => x.id != id) ++
          match outcome with
          | .ok _ => []
          | .no reason => [r.failed reason false]
          | .broke reason => [r.failed reason true] }
    match (a.find r.fact), outcome with
    | some f, .ok value =>
      if r.aside then setAside a r (if f.secret then "known" else value.text) s
      else
        match f.work with
        | none => s
        | some w =>
          if w.act then finish a now f w r value s
          else if current r.inputs s.known then
            { s with
              known := learn s.known
                { fact := f.name, value := value, trust := .verified, inputs := r.inputs,
                  since := now } }
          else s
    | _, .no reason => if r.aside then setAside a r reason s else s
    | _, _ => if r.aside then setAside a r "it could not be looked up" s else s

/-- How often in a row the model has declined to answer what they said. -/
def declines (s : State) : Nat :=
  ((s.talk.reverse.filter fun t => t.who == .person).takeWhile fun t => s.hidden.contains t.id).length

/-- Application code that the conversation is waiting for. -/
def pending (a : Agent) (s : State) : Bool :=
  s.runs.any fun r => !r.late && (r.aside || awaited a s r.fact || (s.leaving && a.isAct r.fact))

/-- They want nothing more, and the last that they heard was that their work is done. -/
def content (s : State) : Bool :=
  !s.unread && !s.news && !s.due && s.wants.isEmpty
    && (s.talk.getLast?.map fun t => t.receipt).getD false

/-- There is no answer to come from the model. Then we say so, and nothing is changed until they have
been understood. But if they said yes, the engine has gone ahead, and they need not say that again. What
else they said may still be missing if it failed, and what came of the work if it declined to tell them,
so it is asked again. -/
def excuse (a : Agent) (final : Bool) (s : State) : State :=
  let first := s.unread
  let s := { s with unread := s.unread && s.agreed.isNone }
  if final && first && s.agreed.isSome then { s with news := s.news || s.due }
  else if s.agreed.isSome && pending a s then s
  else if s.agreed.isSome && s.extra < 2 && final != content s then
    { s with news := true, extra := s.extra + 1 }
  else if content s then s
  else
    let s := { utter { text := a.fallback } s with news := false }
    if a.human && (4 ≤ s.lost || 4 ≤ declines s) then handOff "the model does not answer" s else s

/-- The model did not answer. It is asked once more, unless it declined to. In that case it is not shown
again what they said last. -/
def onLost (a : Agent) (call : Nat) (declined : Bool) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call then s
    else
      -- If it was about a guess, they have not said it yet.
      let final := declined && t.guess.isNone
      let news := s.news
      let s := dropThought s
      let s : State :=
        { s with
          lost := if declined then s.lost else s.lost + 1
          hidden := if !final then s.hidden else
            s.hidden ++ (s.talk.filter fun x => x.who == .person && s.latest ≤ x.id).map fun x => x.id }
      if (!final && s.lost < 2) || s.person then { s with news := true }
      else excuse a final { s with news := news }

/-- What follows if the application has another value for `f` now, or none. If it is about something that
they want, the model hears of it. -/
def onMoved (a : Agent) (f : Fact) (same : Bool) (s next : State) : State :=
  if same || !s.wants.any fun w => a.leads a.depth w f.name then next
  else
    { next with
      news := true
      lacked := s.lacked ++ (lacking a s).filter fun x => !s.lacked.contains x }

/-- The application supplies something, or takes it back. -/
def onTold (a : Agent) (now : Time) (fact : String) (value : Option Value) (s : State) : State :=
  match a.find fact with
  | none => s
  | some f =>
    match f.how, value with
    | .given, some v =>
      onMoved a f (((look s.known f.name).map fun k => k.value.data == v.data).getD false) s
        { s with known := learn s.known { fact := f.name, value := v, trust := .verified, since := now } }
    | .given, none =>
      onMoved a f (look s.known f.name).isNone s { s with known := forget s.known [f.name] }
    | _, _ => s

def absorb (a : Agent) (now : Time) (e : Event) (s : State) : State :=
  match e with
  | .begin => utter { text := a.opening } s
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
  | .lost call declined => onLost a call declined s
  | .ran id outcome => onRan a now id outcome s
  | .told fact value => onTold a now fact value s
  | .gone => { abandon s with over := true }
  | .tick => s

/-! ## Time -/

/-- Lets go of what is out of date. -/
def expire (a : Agent) (now : Time) (s : State) : State :=
  { s with
    known := s.known.filter fun k =>
      (((a.find k.fact).bind fun f => f.lasts).map fun d => decide (now ≤ k.since + d)).getD true }

/-- When we stop waiting for it. -/
def Run.due (r : Run) (a : Agent) : Time :=
  r.since + (((a.find r.fact).bind fun f => f.work).bind fun w => w.limit).getD a.pace.limit

/-- Stops waiting for what takes too long. -/
def overdue (a : Agent) (now : Time) (s : State) : State :=
  let late := s.runs.filter fun r => !r.late && r.due a ≤ now
  let s := if late.isEmpty then s
    else
      { s with
        runs := s.runs.map fun r => if r.due a ≤ now then { r with late := true } else r
        failures := s.failures ++ late.map fun r => r.failed "it took too long" true
        news := s.news || late.any (matters a s) }
  let s := (late.filter fun r => r.aside).foldl (fun s r => setAside a r "it took too long" s) s
  match s.thought with
  | some t => if t.since + a.pace.limit ≤ now then onLost a t.id false s else s
  | none => s

/-- There is more to come about what they said, so it is too early to answer. -/
def coming (a : Agent) (s : State) : Bool :=
  pending a s || s.runs.any fun r => !r.late && r.about a

/-- Not the same words each time that they have to wait. -/
def nextFiller (a : Agent) (s : State) : String :=
  let turns := (s.talk.filter fun t => t.who == .person).length
  ((a.fillers.drop ((turns - 1 + s.fillers) % a.fillers.length)).head?).getD ""

/-- It is time to break the silence. That is no answer, so one is still owed. -/
def filler (a : Agent) (s : State) : State :=
  let s := { s with owed := none }
  let untold := s.runs.find? fun r =>
    !r.told && !r.late && !r.aside && awaited a s r.fact
      && !(fill ((((a.find r.fact).bind fun f => f.work).map fun w => w.wait).getD []) r.inputs).isEmpty
  let next := match untold with
    | some r => tellWait a r s
    | none =>
      { utter { text := nextFiller a s } s with fillers := s.fillers + 1 }
  { next with unanswered := s.unanswered }

/-- Nobody has said anything for a while: the model checks in, or says goodbye. -/
def nudge (a : Agent) (now : Time) (s : State) : State :=
  think a now none ""
    { s with
      quiet := none
      lull := true
      nudged := s.nudged + 1
      leaving := a.pace.nudges ≤ s.nudged }

/-- Nobody is talking and there is nothing to do. -/
def idle (a : Agent) (now : Time) (s : State) : State :=
  if s.leaving then { s with over := true, out := s.out ++ [.leave] }
  else if s.unanswered && !unheard s then
    { utter { text := a.fallback } s with unanswered := false }
  else if a.pace.quiet == 0 then s
  else
    match s.quiet with
    | none =>
      { s with quiet := some (now + (if s.patient then 4 * a.pace.quiet else a.pace.quiet)) }
    | some due => if due ≤ now then nudge a now s else s

/-- Watches the silence. While it is their turn to say yes or no, we owe them nothing, even if the
model has yet to hang up. -/
def watch (a : Agent) (now : Time) (s : State) : State :=
  if s.person || audible s || (s.thought.isSome && asking a s && settled s) then s
  else if s.thought.isSome
      || (!asking a s && (pending a s || (s.unanswered && coming a s))) then
    match s.owed with
    | none => { s with owed := some (now + a.pace.again * max 1 s.fillers) }
    | some due => if due ≤ now then filler a s else s
  else idle a now { s with owed := none }

/-- The next moment at which something has to happen. What is due already has been dealt with, or
waits for something else than time. -/
def alarm (a : Agent) (now : Time) (s : State) : Option Time :=
  ((s.owed.toList ++ s.quiet.toList
    ++ (s.runs.filter fun r => !r.late).map (fun r => r.due a)
    ++ s.thought.toList.map fun t => t.since + a.pace.limit).filter fun t => decide (now < t)).foldl
      (fun soonest t => some (min t (soonest.getD t))) none

/-- It is time to ask the model. It is not asked while lookups are still coming in, unless the
person has said something meanwhile. And not without end: whatever it notes may lead to more news. -/
def curious (a : Agent) (s : State) : Bool :=
  s.news && s.thought.isNone && !s.person && (s.calls < 8 || !(arrived a s).isEmpty)
    && (s.unread || (!asking a s && !coming a s))

/-- They are waiting for an answer, and none is coming. -/
def forgotten (a : Agent) (s : State) : Bool :=
  s.unanswered && !s.news && s.thought.isNone && !s.person && !audible s && !asking a s
    && !coming a s && !s.leaving && s.extra < 2

def rest (a : Agent) (now : Time) (s : State) : State :=
  let s := if forgotten a s then { s with news := true, extra := s.extra + 1 } else s
  let s := if curious a s then think a now none "" s else s
  let s := watch a now s
  if s.over then s
  else (alarm a now s).map (fun t => { s with out := s.out ++ [.wake t] }) |>.getD s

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
    else
      let s := giveUp a s
      rest a now (drive a now (2 * a.facts.length + s.receipts.length + s.wants.length + 4) s)

end Penny
