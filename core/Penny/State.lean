import Penny.Agent

/-!
# What the engine remembers

The state is a value. Together with the agent it determines everything the engine does next, so a
conversation can be stored, resumed, replayed and tested without a model or a microphone.
-/

namespace Penny

/-- A value that something else was built from. -/
structure Input where
  fact : String
  value : Value
  trust : Trust
deriving Repr, DecidableEq

/-- A line in the notebook: a fact, with everything it was built from. It counts only while all of
that still counts; see `look`. -/
structure Known where
  fact : String
  value : Value
  trust : Trust
  inputs : List Input := []
  since : Time
  /-- Something that was done. Its `inputs` are what the person gave for it. It stays done when one of
  them is forgotten, and no longer counts when one has become something else. -/
  firm : Bool := false
  /-- Work that changed something has put it out of date. It no longer counts. -/
  spent : Bool := false
  /-- What they say from this turn on, they say after it was noted, and it can correct it. -/
  turn : Nat := 0
deriving Repr, DecidableEq

/-- Application code that is running. -/
structure Run where
  id : Nat
  fact : String
  inputs : List Input
  /-- What the person, the application or the model gave for it, however many lookups lie in between. -/
  roots : List Input := []
  since : Time
  /-- The person has been told that we are waiting for this. -/
  told : Bool := false
  /-- It took too long. We no longer wait, but a late result still counts. -/
  late : Bool := false
  /-- A what-if: the result is told to the model, and changes nothing that we know. -/
  aside : Bool := false
  /-- While it was being done, they asked for it once more. -/
  again : Bool := false
  /-- While it was being done, they asked for something else, so what they say now is about that. -/
  past : Bool := false
deriving Repr, DecidableEq

structure Failure where
  /-- The run that failed. -/
  id : Nat
  fact : String
  inputs : List Input
  roots : List Input := []
  reason : String
  /-- It broke or took too long, as opposed to an answer of "no". For work that changes something
  this means that we cannot tell whether it happened. -/
  broke : Bool := false
  /-- The person insists on the same values, so they may be tried again. It still counts as a try. -/
  again : Bool := false
  /-- It was only a what-if. -/
  aside : Bool := false
deriving Repr, DecidableEq

/-- Work that changed something, and that is done. -/
structure Deed where
  fact : String
  inputs : List Input
  value : Value
  since : Time
deriving Repr, DecidableEq

inductive Speaker | person | agent
deriving Repr, DecidableEq

inductive Hearing
  /-- On its way to the person. -/
  | saying
  | heard
  /-- The person talked over it. `text` is only what they heard. -/
  | cut
deriving Repr, DecidableEq

/-- One thing that was said. -/
structure Turn where
  id : Nat := 0
  who : Speaker := .agent
  text : String
  /-- The person's words in lower case and without punctuation, so that quotes can be found. -/
  plain : String := ""
  hearing : Hearing := .heard
  /-- These are the model's own words. -/
  own : Bool := false
  /-- The fact whose exact words these are. -/
  line : Option String := none
  inputs : List Input := []
  /-- What the person, the application and the model gave for it. -/
  roots : List Input := []
  /-- The part that has to get through, if they talk over the rest. -/
  core : String := ""
  /-- This is news of finished work. If it does not get through, it is said again. -/
  receipt : Bool := false
  /-- The last turn of ours that they had seen when they began to say this, if the host knows. -/
  seen : Option Nat := none
deriving Repr, DecidableEq

/-- Words of theirs that may answer what we said in turn `turn`: they came after it, and had not
crossed with it. A button is not words. -/
def Turn.answers (t : Turn) (turn : Nat) : Bool :=
  t.who == .person && !t.plain.isEmpty && turn < t.id && turn ≤ t.seen.getD turn

/-- These are the model's own words, from this call. -/
def Turn.isOf (t : Turn) (call : Nat) : Bool :=
  t.id == call && t.own

/-- A line that asks for a yes, together with the values in it. New words answer it only while it is
the last thing we said, because a later "yes" may be meant for something else. -/
structure Question where
  /-- The turn in which it was put. -/
  turn : Nat
  /-- What they heard of it. -/
  text : String
  fact : String
  inputs : List Input
  /-- What the person, the application and the model gave for it. -/
  roots : List Input := []
deriving Repr, DecidableEq

/-- It was put with a value for `fact`, or with something that was made from one. -/
def Question.isAbout (q : Question) (fact : String) : Bool :=
  (q.inputs ++ q.roots).any fun i => i.fact == fact

/-- Something the model noted down. -/
structure Note where
  fact : String
  value : Value
  /-- The person's own words for it, in the same plain form as `Turn.plain`. -/
  quote : String := ""
deriving Repr, DecidableEq

/-- What a reply to a question amounts to. -/
inductive Reading
  /-- A clear yes to exactly that. -/
  | yes
  | no
  /-- Anything else: a question, a condition, a correction, or something unrelated. -/
  | other
deriving Repr, DecidableEq

/-- A question and the reply to it. It is read by itself, without the rest of the conversation, so
that nothing said earlier can colour the reading. -/
structure Exchange where
  question : String
  reply : String
deriving Repr, DecidableEq

/-- A lookup with other values than the ones we have: "and what would it be for fifty?" -/
structure Suppose where
  fact : String
  given : List Note
deriving Repr, DecidableEq

/-- All that a model can hand to the engine besides words to say. -/
structure Notes where
  facts : List Note := []
  /-- What they ask for. What they want most comes first. -/
  want : List String := []
  drop : List String := []
  /-- The facts it has just asked them for. -/
  asked : List String := []
  suppose : List Suppose := []
  /-- The person asked for a moment. -/
  wait : Bool := false
  /-- The person asked for a human. -/
  human : Bool := false
  /-- The person is done. -/
  bye : Bool := false
  /-- What the host could not make sense of, such as a date that is not one. -/
  faults : List String := []
deriving Repr, DecidableEq

/-- Every note in it, for what-ifs as well. -/
def Notes.all (notes : Notes) : List Note :=
  notes.facts ++ notes.suppose.flatMap fun x => x.given

/-- A model call in progress. -/
structure Thought where
  id : Nat
  since : Time
  /-- The person's words so far, if we started before they had certainly finished: plain, and as
  they were written down. -/
  guess : Option String := none
  draft : String := ""
  /-- We asked for a yes, and it is being read whether this was one. -/
  question : Option Question := none
  reading : Option Reading := none
  /-- Words that are being held back until both of these are clear. -/
  words : String := ""
  /-- What is still to come is not spoken: they said yes, and the engine goes ahead, or it broke off
  and would have a hole in it. -/
  muted : Bool := false
  /-- What it was told is missing, and what it says it asked for. -/
  shown : List String := []
  asked : List String := []
  /-- What it was told they want. Noting that again is not a new wish. -/
  wants : List String := []
  /-- The what-if results that it was given. -/
  asides : List String := []
  /-- It was shown something that they have to hear before we may ask for a yes. -/
  due : Bool := false
  /-- It was asked whether they are really leaving. -/
  parting : Bool := false
  /-- It has handed in its notes. Anything it says after that is ignored. -/
  noted : Bool := false
  /-- Its notes, while they are held back too. -/
  notes : Option Notes := none
  finished : Bool := false
deriving Repr, DecidableEq

/-- Nothing that comes of it may be heard or used yet. -/
def Thought.held (t : Thought) : Bool :=
  t.guess.isSome || (t.question.isSome && t.reading.isNone)

/-- What the model is shown. -/
structure Message where
  who : Speaker
  text : String
deriving Repr, DecidableEq

structure Prompt where
  /-- The same for the whole conversation, so providers can cache it. -/
  system : String
  /-- Only ever grows, for the same reason. -/
  messages : List Message
  /-- Where things stand now. Goes last. -/
  situation : String
deriving Repr, DecidableEq

/-- What the host has to do. -/
inductive Effect
  /-- Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an
  `exchange`, also have it read whether the reply is a yes, at the same time and by itself, and
  report `read`. -/
  | think (id : Nat) (prompt : Prompt) (exchange : Option Exchange)
  /-- Abandon that model call. Nothing more follows under its id. -/
  | forget (id : Nat)
  /-- Say this next. More text may follow under the same id. -/
  | say (id : Nat) (text : String)
  /-- Nothing more follows under this id. -/
  | close (id : Nat)
  /-- Stop talking at once, and report `cut` for what was playing. -/
  | hush
  /-- Run application code for this fact, and report `ran`. -/
  | run (id : Nat) (fact : String) (inputs : List Input)
  /-- Send `tick` at this time. Replaces the previous alarm. -/
  | wake (time : Time)
  /-- Pass the conversation to a person. -/
  | handoff (reason : String)
  /-- End the conversation once everything has been played. -/
  | leave
deriving Repr, DecidableEq

/-- What a what-if lookup came to. -/
structure Aside where
  fact : String
  inputs : List Input
  /-- For the model. -/
  text : String
  /-- The turn in which the model has told them, though they may not have heard it yet. -/
  turn : Option Nat := none
deriving Repr, DecidableEq

structure State where
  /-- The notebook. Read it with `look`. -/
  known : List Known := []
  /-- What the person wants, most recent first. A side question goes on top, and what was under it
  comes back when it is done. -/
  wants : List String := []
  /-- What they have told us or have been asked for, latest first. It tells which way they go where
  there are several. -/
  leaning : List String := []
  runs : List Run := []
  failures : List Failure := []
  deeds : List Deed := []
  /-- Results of what-if lookups. -/
  asides : List Aside := []
  /-- Everything said, oldest first. -/
  talk : List Turn := []
  /-- Turns of theirs that the model has declined to answer. They are not shown to it again, or else it
  would decline for ever. -/
  hidden : List Nat := []
  /-- News of finished work that the person has yet to be told. -/
  receipts : List Turn := []
  /-- Heard, and waiting for a yes. -/
  question : Option Question := none
  /-- Questions they have heard so far, so as not to ask the same thing for ever. -/
  asked : List Question := []
  /-- Questions the person said no to. -/
  declined : List Question := []
  thought : Option Thought := none
  /-- Something happened that the model should respond to. -/
  news : Bool := false
  /-- The person said something that has not been understood yet. Nothing is done meanwhile. -/
  unread : Bool := false
  /-- The first turn of what they said last. What is noted from there on can correct what we know. -/
  latest : Nat := 0
  /-- There is something that the model has not been shown yet, and that they have to hear before we
  may ask for a yes. -/
  due : Bool := false
  /-- What the model got wrong, for it to correct. -/
  refused : List String := []
  /-- Extra model calls since the person last spoke, to put something right. -/
  extra : Nat := 0
  /-- All model calls since then. Each may lead to work, and that to the next call, so there has to be
  an end to it. -/
  calls : Nat := 0
  /-- Model calls that failed in a row. -/
  lost : Nat := 0
  /-- The person is talking right now. -/
  person : Bool := false
  /-- The person is waiting for us, and must hear something by this time. -/
  owed : Option Time := none
  /-- They have said something, and have not had an answer since. A filler is none. -/
  unanswered : Bool := false
  /-- The question that they said yes to with what they said last. -/
  agreed : Option String := none
  fillers : Nat := 0
  /-- How many have been said since the beginning. They take turns. -/
  filled : Nat := 0
  /-- How often in a row we were not heard to the end, although nobody interrupted us. -/
  missed : Nat := 0
  /-- Nobody is talking. Check in at this time. -/
  quiet : Option Time := none
  /-- They asked for a moment, so we leave them more time. -/
  patient : Bool := false
  /-- What the model has asked them back about, as we know it. Until they answer, or it has become
  something else, we ask for no yes, because their answer could be taken for one. -/
  recheck : List Input := []
  /-- What the model has asked them for with its last words. As long as that is missing, we put no question
  of ours behind it. -/
  sought : List String := []
  /-- What they have just said for a choice before there was anything to choose from, as the model noted it. It
  is reminded of that as soon as the choices are there. It ends when they say something else, because that may
  have taken it back. -/
  hints : List Note := []
  /-- In how many turns of theirs in a row it has done so. A model that always lists something must not
  keep us from ever asking. -/
  rechecks : Nat := 0
  /-- What was lacking when the application last reported something that the model has not seen yet. -/
  lacked : List String := []
  nudged : Nat := 0
  /-- They have been silent for so long that we should check in. -/
  lull : Bool := false
  /-- The conversation ends when the work in hand is done. -/
  leaving : Bool := false
  over : Bool := false
  nextId : Nat := 1
  /-- Effects of the current step, in order. -/
  out : List Effect := []
deriving Repr, DecidableEq

/-- They have said something since it was put. Whether that was a yes is for a model to read. -/
def Question.replied (q : Question) (s : State) : Bool :=
  s.talk.any fun t => t.answers q.turn

/-- The turn that tells them this is still being played. -/
def Aside.telling (x : Aside) (s : State) : Bool :=
  (x.turn.map fun id => s.talk.any fun t => t.id == id && t.hearing == .saying).getD false

/-- They have heard it, or the model saw no need to tell them. -/
def Aside.told (x : Aside) (s : State) : Bool :=
  x.turn.isSome && !x.telling s

/-! ## The notebook -/

/-- Finds an entry and makes sure that it still counts: everything it was built from has to count
too, and has to have the same value as then. `fuel` bounds the depth. -/
def alive : Nat → List Known → String → Option Known
  | 0, _, _ => none
  | fuel + 1, known, fact =>
    match known.find? fun k => k.fact == fact with
    | none => none
    | some k =>
      if !k.spent && k.inputs.all fun i =>
          match alive fuel known i.fact with
          | some x => x.value.data == i.value.data
          | none => k.firm
      then some k else none

/-- What we know about `fact` now. Nothing can outlive a value it was built from, and what was built
from a value counts again when that value comes back. -/
def look (known : List Known) (fact : String) : Option Known :=
  alive (known.length + 1) known fact

/-- Writes down a fact in place of what we knew about it. -/
def learn (known : List Known) (k : Known) : List Known :=
  k :: known.filter fun other => other.fact != k.fact

def forget (known : List Known) (facts : List String) : List Known :=
  known.filter fun k => !facts.contains k.fact

/-- These facts no longer count, but it is still on record what they belonged to. -/
def retire (known : List Known) (facts : List String) : List Known :=
  known.map fun k => if facts.contains k.fact then { k with spent := true } else k

/-- The inputs still have the values they had. -/
def current (inputs : List Input) (known : List Known) : Bool :=
  inputs.all fun i =>
    match look known i.fact with
    | some k => k.value.data == i.value.data
    | none => false

/-- None of the inputs has another value now, though some may have been forgotten. -/
def undisturbed (inputs : List Input) (known : List Known) : Bool :=
  inputs.all fun i =>
    match look known i.fact with
    | some k => k.value.data == i.value.data
    | none => true

/-- What was known belongs to something that has changed since, so an answer has to be given again.
The list of a `pick` does not count: when it is looked up again, what they said may still be on it. -/
def Fact.lapsed (f : Fact) (known : List Known) : Bool :=
  match known.find? fun k => k.fact == f.name with
  | none => false
  | some k => !current (k.inputs.filter fun i => !f.picksFrom i.fact) known

/-- Something has been done with this value already, or it is out of date because of something that was
done. If they asked for two things at once, the other one is still good. -/
def Fact.used (f : Fact) (value : Value) (s : State) : Bool :=
  (s.deeds.any fun d => d.inputs.any fun i => i.fact == f.name && i.value.data == value.data)
    || s.known.any fun k => k.fact == f.name && k.spent && k.value.data == value.data

/-- Not only their last words may tell what they want for `fact`. If something has been done with an answer
already, older words may have been about that, and if it no longer counts, they would not be taken. -/
def recalls (a : Agent) (s : State) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.lasts.isNone && !f.lapsed s.known).getD false
    && !(s.deeds.any fun d => a.leads a.depth d.fact fact)
    && !s.known.any fun k => k.fact == fact && k.spent

/-! ## Needs -/

def Need.holds (n : Need) (known : List Known) : Bool :=
  match look known n.fact with
  | some k => k.trust.covers n.trust && n.test.passes k.value
  | none => false

/-- Everything `f` needs is known, trusted enough, and passes its tests. -/
def Fact.ready (f : Fact) (known : List Known) : Bool :=
  f.allNeeds.all fun group => group.any fun way => way.all fun n => n.holds known

/-- Every fact once. -/
def distinct (inputs : List Input) : List Input :=
  inputs.foldl (fun all i => if all.any fun x => x.fact == i.fact then all else all ++ [i]) []

/-- The values that satisfy the needs of `f`: what it will be built from. A way that does not hold as
a whole has no part in it. -/
def Fact.gather (f : Fact) (known : List Known) : List Input :=
  distinct (f.allNeeds.flatMap fun group =>
    (group.filter fun way => way.all fun n => n.holds known).flatMap fun way => way.filterMap fun n =>
      (look known n.fact).map fun k => { fact := k.fact, value := k.value, trust := k.trust })

/-- `inputs` alone are enough to meet the need. -/
def Need.metBy (n : Need) (inputs : List Input) : Bool :=
  inputs.any fun i => i.fact == n.fact && i.trust.covers n.trust && n.test.passes i.value

/-- `inputs` alone are enough for everything that `f` needs. -/
def Fact.metBy (f : Fact) (inputs : List Input) : Bool :=
  f.allNeeds.all fun group => group.any fun way => way.all fun n => n.metBy inputs

/-- Leaves out what they have not said yes to, if there is a yes among the inputs: another way to meet
a need may have turned up since we asked. -/
def agreed (a : Agent) (known : List Known) (inputs : List Input) : List Input :=
  let yeses := inputs.filter fun i => a.isConfirm i.fact
  inputs.filter fun i => yeses.all fun yes =>
    yes.fact == i.fact
      || (((look known yes.fact).map fun k => k.inputs).getD []).any fun x => x.fact == i.fact

/-- Follows `inputs` back to what the person, the application or the model gave. `fuel` bounds the
depth. -/
def rootsOf (a : Agent) (known : List Known) : Nat → List Input → List Input
  | 0, _ => []
  | fuel + 1, inputs =>
    distinct (inputs.flatMap fun i =>
      (if ((a.find i.fact).map fun f => f.open || f.supplied).getD false then [i] else [])
        ++ rootsOf a known fuel (((look known i.fact).map fun k => k.inputs).getD []))

/-! ## Lines -/

def Piece.fill (p : Piece) (inputs : List Input) : String :=
  match p with
  | .words text => text
  | .value facts =>
    let texts := facts.filterMap fun fact =>
      (inputs.find? fun i => i.fact == fact).map fun i => i.value.text
    if texts.isEmpty then "…" else ", ".intercalate texts

/-- The text of a line, with its values filled in. -/
def fill (line : Line) (inputs : List Input) : String :=
  line.foldl (fun text piece => text ++ piece.fill inputs) ""

structure Split where
  seen : Line := []
  kept : Line := []

/-- The line up to and including its last value, or all of it if there is none. People often answer
during the words after that. -/
def gist (line : Line) : Line :=
  let split := line.foldl (fun (s : Split) piece =>
    let seen := s.seen ++ [piece]
    match piece with
    | .words _ => { s with seen := seen }
    | .value _ => { seen := seen, kept := seen }) {}
  if split.kept.isEmpty then line else split.kept

/-! ## Quotes -/

namespace Text

/-- `hay` contains `needle`, which must not be empty. -/
def has (hay needle : String) : Bool :=
  !needle.isEmpty && (hay.splitOn needle).length > 1

end Text

/-- The person has used these words, in this order, since turn `first`, even if they paused in
between. This is how the model proves what it notes down. -/
def quoted (talk : List Turn) (first : Nat) (quote : String) : Bool :=
  let theirs := talk.filter fun t => t.who == .person && first ≤ t.id && !t.plain.isEmpty
  !quote.isEmpty
    && Text.has (" " ++ " ".intercalate (theirs.map fun t => t.plain) ++ " ") (" " ++ quote ++ " ")

end Penny
