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
  /-- Set when the value is a whole number, so that `atMost` and `atLeast` can compare it. -/
  number : Option Int := none
deriving Repr, DecidableEq

structure Value where
  /-- What application code receives, as JSON text. Compared for equality, never interpreted. -/
  data : String
  /-- What is said aloud and shown to the model. -/
  text : String
  /-- Set when the value is a whole number, so that `atMost` and `atLeast` can compare it. -/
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
  | known
  | is (data : String)
  | isNot (data : String)
  | atMost (limit : Int)
  | atLeast (limit : Int)
deriving Repr, DecidableEq

def Test.passes (t : Test) (v : Value) : Bool :=
  match t with
  | .known => true
  | .is data => v.data == data
  | .isNot data => v.data != data
  | .atMost limit => (v.number.map fun n => decide (n ≤ limit)).getD false
  | .atLeast limit => (v.number.map fun n => decide (limit ≤ n)).getD false

structure Need where
  fact : String
  trust : Trust := .heard
  test : Test := .known
deriving Repr, DecidableEq

/-! ## Exact words -/

inductive Piece
  | words (text : String)
  /-- The text of a fact, filled in when the line is spoken. -/
  | value (fact : String)
deriving Repr, DecidableEq

/-- Words the engine says itself, exactly as written. -/
abbrev Line := List Piece

/-! ## Facts -/

inductive How
  /-- The person tells us, in words that can be quoted. -/
  | ask
  /-- The model works it out, for example a search query. -/
  | infer
  /-- The person picks one of the items that application code put in the fact `list`. -/
  | pick (list : String)
  /-- Application code finds it out or does it. `act` marks work that changes something. After
  `tries` failures it is not started again in this conversation. `changes` names the facts that are
  out of date once the work is done; leave it out, and everything that was looked up is. -/
  | run (act : Bool) (wait : Line) (done : Line) (tries : Nat) (changes : Option (List String))
  /-- We tell the person `line`. The fact holds once they have heard all of it, and, if `agree` is
  set, once they have said yes to it. With `once`, that yes is used up by the work it was for. -/
  | say (line : Line) (agree : Bool) (once : Bool)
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
  /-- Every group must hold; a group holds when any one of its needs does. -/
  needs : List (List Need) := []
  /-- How long it stays true once learned. Identity checks should expire. -/
  lasts : Option Time := none
  /-- Never show the value to the model, only that it is known. -/
  secret : Bool := false
deriving Repr, DecidableEq

/-- Timing. The defaults suit a phone call; a chat waits longer before it fills a silence. -/
structure Pace where
  /-- The longest silence before the first word of a reply. -/
  first : Time := 800
  /-- The longest silence while work continues after that. -/
  again : Time := 6000
  /-- How long application code may take before its outcome counts as unknown. -/
  limit : Time := 15000
  /-- How long the person may be quiet before we check in. Zero means for ever. -/
  quiet : Time := 9000
  /-- How often we check in before we say goodbye. The model finds the words. -/
  nudges : Nat := 2
deriving Repr, DecidableEq

structure Agent where
  /-- Who the agent is, in the second person: "You are the AI receptionist at …". -/
  role : String
  facts : List Fact
  /-- Facts the person can ask for. -/
  can : List String := []
  /-- Facts the engine keeps up to date without being asked, such as an opening line or a lookup
  that should run as soon as it can. -/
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
def Fact.allNeeds (f : Fact) : List (List Need) :=
  match f.how with
  | .pick list => [{ fact := list }] :: f.needs
  | _ => f.needs

/-- Work that changes something. -/
def Fact.acts (f : Fact) : Bool :=
  match f.how with
  | .run act _ _ _ _ => act
  | _ => false

/-- A line that wants a yes. -/
def Fact.agrees (f : Fact) : Bool :=
  match f.how with
  | .say _ agree _ => agree
  | _ => false

/-- A yes that is used up by the work it was for. -/
def Fact.once (f : Fact) : Bool :=
  match f.how with
  | .say _ agree once => agree && once
  | _ => false

end Penny
