/-!
# What an agent is

An agent is a list of facts. Each fact says how it can be learned and what it `needs` first. That is
the whole configuration language: the engine finds out what to do next by working backwards from
what the person wants, the way `make` works backwards from a target.
-/

namespace Penny

/-- Milliseconds. The host supplies the current time with every event; the core has no clock. -/
abbrev Time := Nat

/-! ## Values -/

/-- One choice out of a list. No two choices of a list have the same text. -/
structure Item where
  /-- What application code receives, as JSON text. Compared for equality, never interpreted. -/
  data : String
  /-- What is said aloud and shown to the model. -/
  text : String
  /-- Set when the value is a number, in ten-thousandths, so that `atMost` and `atLeast` compare
  exactly. -/
  number : Option Int := none
deriving Repr, DecidableEq

structure Value where
  /-- What application code receives, as JSON text. Compared for equality, never interpreted. -/
  data : String
  /-- What is said aloud and shown to the model. -/
  text : String
  /-- Set when the value is a number, in ten-thousandths, so that `atMost` and `atLeast` compare
  exactly. -/
  number : Option Int := none
  /-- The choices, when the value is a list that a `pick` fact can choose from. -/
  items : List Item := []
deriving Repr, DecidableEq

def Item.value (i : Item) : Value := { data := i.data, text := i.text, number := i.number }

/-- How a value is known. Nothing the model does can produce `verified`. -/
inductive Trust
  /-- The model's own judgement. -/
  | assumed
  /-- The person said it, and their words are on record. -/
  | heard
  /-- Application code said it, or the engine saw it happen. -/
  | verified
deriving Repr, DecidableEq

def Trust.covers (got need : Trust) : Bool :=
  match got, need with
  | .verified, _ => true
  | .heard, .verified => false
  | .heard, _ => true
  | .assumed, .assumed => true
  | .assumed, _ => false

/-! ## Needs

There is no "not known": every test asks for something that is there. A missing value can therefore
never open a gate. -/

inductive Test
  /-- It is known, and it is not "no": a check that comes out false opens nothing. -/
  | holds
  /-- It is known, whatever it is. -/
  | known
  | is (data : String)
  | isNot (data : String)
  | atMost (limit : Int)
  | atLeast (limit : Int)
deriving Repr, DecidableEq

def Test.passes (t : Test) (v : Value) : Bool :=
  match t with
  | .holds => v.data != "false"
  | .known => true
  | .is data => v.data == data
  | .isNot data => v.data != data
  | .atMost limit => (v.number.map fun n => decide (n ≤ limit)).getD false
  | .atLeast limit => (v.number.map fun n => decide (limit ≤ n)).getD false

structure Need where
  fact : String
  trust : Trust := .heard
  test : Test := .holds
deriving Repr, DecidableEq

/-- These needs together are one way to meet a group. -/
abbrev Way := List Need

/-! ## Exact words -/

inductive Piece
  | words (text : String)
  /-- The texts of those of these facts that are there, filled in when the line is spoken. More than
  one only where any of several will do. -/
  | value (facts : List String)
deriving Repr, DecidableEq

/-- Words the engine says itself, exactly as written. -/
abbrev Line := List Piece

/-! ## Facts -/

/-- Application code: what it is for, and how it is announced. -/
structure Work where
  /-- It changes something, as opposed to finding something out. -/
  act : Bool := false
  /-- Said if we have to wait for it. -/
  wait : Line := []
  /-- Said when it is done. -/
  done : Line := []
  /-- After so many attempts that came to nothing it is not started again in this conversation. Leave
  it out, and only errors count, up to three. -/
  tries : Option Nat := none
  /-- The facts that are out of date once it is done. Leave it out, and everything is that was
  looked up and that the model can see. -/
  changes : Option (List String) := none
  /-- How long it may take before we stop waiting. -/
  limit : Option Time := none
deriving Repr, DecidableEq

inductive How
  /-- The person tells us, in words that can be quoted. -/
  | ask
  /-- The model works it out, for example a search query. -/
  | infer
  /-- The person picks one of the items that application code put in the fact `list`. -/
  | pick (list : String)
  /-- Application code finds it out or does it. -/
  | run (work : Work)
  /-- We tell the person `line`. The fact holds once they have heard all of it. -/
  | say (line : Line)
  /-- We ask `line`, and the fact holds once they have said yes to it. That yes is good for one
  piece of work, started before they say anything else. With `button`, words are not enough. -/
  | confirm (line : Line) (button : Bool)
  /-- Reference text. The model sees it only when the needs hold. -/
  | know (text : String)
  /-- The application supplies it, for example the signed-in customer. -/
  | given
deriving Repr, DecidableEq

structure Fact where
  name : String
  /-- What the fact is, in a few words, for the model. -/
  about : String
  how : How
  /-- Every group must hold; a group holds when any one of its ways does as a whole. -/
  needs : List (List Way) := []
  /-- How long it stays true once learned. -/
  lasts : Option Time := none
  /-- Never show the value to the model or say it, only that it is known. -/
  secret : Bool := false
  /-- The application supplies it, but the person chooses it there, like the bike that they have open. -/
  chosen : Bool := false
deriving Repr, DecidableEq

/-- Timing. The defaults suit a phone call. In a chat, where a silence means nothing, the host makes
`first` longer and sets `quiet` to zero. -/
structure Pace where
  /-- The longest silence before the first word of a reply. -/
  first : Time := 800
  /-- The longest silence while work continues after that. It grows each time we fill it. -/
  again : Time := 6000
  /-- How long application code and the model may take before we stop waiting. -/
  limit : Time := 15000
  /-- How long the person may be quiet before we check in. Zero means for ever. -/
  quiet : Time := 9000
  /-- How often we check in before we say goodbye. The model finds the words. -/
  nudges : Nat := 2
deriving Repr, DecidableEq

structure Agent where
  /-- Who the agent is, in the second person: "You are the AI receptionist at …". -/
  role : String
  /-- Its first words. -/
  opening : String := ""
  facts : List Fact
  /-- Facts the person can ask for. -/
  can : List String := []
  /-- Facts the engine keeps up to date without being asked, such as a legal notice or a lookup that
  should run as soon as it can. -/
  always : List String := []
  /-- Advice for the model. It is followed most of the time; anything that must hold is a need. -/
  guidance : List String := []
  /-- Whether the host can hand the conversation to a person. -/
  human : Bool := false
  /-- Leave out the built-in advice on how to hold a conversation. -/
  bare : Bool := false
  pace : Pace := {}
  /-- Said when a silence has to be broken before the model has found any words. They should be true
  whatever happens next, like "One moment." -/
  fillers : List String := []
  /-- Said when the model cannot be reached, like "Sorry, could you say that again?" -/
  fallback : String := ""
deriving Repr, DecidableEq

def Agent.find (a : Agent) (name : String) : Option Fact :=
  a.facts.find? fun f => f.name == name

/-- What the fact needs, counting the list that a `pick` picks from. -/
def Fact.allNeeds (f : Fact) : List (List Way) :=
  match f.how with
  | .pick list => [[{ fact := list }]] :: f.needs
  | _ => f.needs

/-- The names of everything that it needs or may need. -/
def Fact.needed (f : Fact) : List String :=
  f.allNeeds.flatMap fun group => group.flatMap fun way => way.map fun n => n.fact

/-- It is picked from this list. -/
def Fact.picksFrom (f : Fact) (fact : String) : Bool :=
  match f.how with
  | .pick list => list == fact
  | _ => false

/-- The application code behind it, if there is any. -/
def Fact.work (f : Fact) : Option Work :=
  match f.how with
  | .run work => some work
  | _ => none

/-- Work that changes something. -/
def Fact.acts (f : Fact) : Bool :=
  match f.how with
  | .run work => work.act
  | _ => false

/-- A line that wants a yes. -/
def Fact.confirms (f : Fact) : Bool :=
  match f.how with
  | .confirm _ _ => true
  | _ => false

/-- A yes in words is not enough for it. -/
def Fact.button (f : Fact) : Bool :=
  match f.how with
  | .confirm _ button => button
  | _ => false

/-- Someone can still give another value for it. -/
def Fact.open (f : Fact) : Bool :=
  match f.how with
  | .ask => true
  | .infer => true
  | .pick _ => true
  | _ => false

/-- The model works it out. That may come out differently each time, without anyone wanting something
else. -/
def Fact.guessed (f : Fact) : Bool :=
  match f.how with
  | .infer => true
  | _ => false

/-- Only the application can supply it. -/
def Fact.supplied (f : Fact) : Bool :=
  match f.how with
  | .given => true
  | _ => false

/-- It becomes something else without anybody wanting something else, like a balance after a payment. -/
def Fact.drifts (f : Fact) : Bool :=
  f.supplied && !f.chosen

def Agent.isAct (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.acts).getD false

def Agent.isConfirm (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.confirms).getD false

def Agent.isOpen (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.open).getD false

/-- The model works it out by itself. -/
def Fact.infers (f : Fact) : Bool :=
  match f.how with
  | .infer => true
  | _ => false

/-- It is a choice from a list. -/
def Fact.isPick (f : Fact) : Bool :=
  match f.how with
  | .pick _ => true
  | _ => false

def Agent.isPick (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.isPick).getD false

def Agent.wantsButton (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.button).getD false

/-- `name` needs `fact`, directly or through others. `fuel` bounds the depth. -/
def Agent.leads (a : Agent) : Nat → String → String → Bool
  | 0, _, _ => false
  | fuel + 1, name, fact =>
    name == fact || (((a.find name).map fun f => f.needed).getD []).any fun n => a.leads fuel n fact

/-- Deep enough for everything, because `needs` has no cycles. -/
def Agent.depth (a : Agent) : Nat := a.facts.length + 1

/-- This way has to do with `fact`, directly or through what it needs. -/
def Agent.covers (a : Agent) (fact : String) (way : Way) : Bool :=
  way.any fun n => a.leads a.depth n.fact fact

/-- What work changes, unless the author says: whatever was looked up and can be seen. -/
def Agent.visible (a : Agent) : List String :=
  (a.facts.filter fun f => f.work.isSome && !f.acts && !f.secret).map fun f => f.name

/-- What is out of date once this work is done. -/
def Work.outdates (w : Work) (a : Agent) : List String :=
  w.changes.getD a.visible

/-- It concerns the person: they can ask for it, or it is something that the model is to know. -/
def Fact.shows (f : Fact) (a : Agent) : Bool :=
  match f.how with
  | .know _ => !f.needs.isEmpty
  | _ => a.can.contains f.name || (a.always.contains f.name && !f.acts)

/-- Only acts that go on quietly in the background have a use for it. -/
def Agent.quiet (a : Agent) (fact : String) : Bool :=
  (a.always.any fun w => a.isAct w && a.leads a.depth w fact)
    && !a.facts.any fun f => f.shows a && a.leads a.depth f.name fact

/-- Unless we know better, it is a secret. -/
def Agent.isSecret (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.secret).getD true

end Penny
