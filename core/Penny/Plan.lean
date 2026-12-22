import Penny.State

/-!
# Working backwards

`todo` walks from a wanted fact to the things that have to happen first. It is the only planner:
asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
all just the next thing that is missing.
-/

namespace Penny

/-- Something that has to happen next. -/
inductive Todo
  /-- Get this from the person, or work it out. A job for the model. -/
  | ask (fact : String)
  /-- Everything this work needs is there. -/
  | start (fact : String)
  /-- It is time to say this line. -/
  | tell (fact : String)
  /-- Under way. -/
  | busy (fact : String)
  /-- It did not work with these values, but it may with others. -/
  | fix (fact : String) (reason : String)
  /-- It will not happen in this conversation. -/
  | stuck (fact : String) (reason : String)
deriving Repr, DecidableEq

def Todo.isStuck : Todo → Bool
  | .stuck _ _ => true
  | _ => false

/-- What it asks for, if it is a job for the model. -/
def Todo.asks : Todo → Option String
  | .ask fact => some fact
  | .fix fact _ => some fact
  | _ => none

/-- The fact is known, or, for reference text, may be used. -/
def Fact.holds (f : Fact) (s : State) : Bool :=
  match f.how with
  | .know _ => f.ready s.known
  | _ => (look s.known f.name).isSome

def Agent.isOnce (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.once).getD false

def Agent.isAct (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.acts).getD false

/-- The inputs without the yeses that were used up. -/
def lasting (a : Agent) (inputs : List Input) : List Input :=
  inputs.filter fun i => !a.isOnce i.fact

/-- Someone can still give another value for it. -/
def Fact.open (f : Fact) : Bool :=
  match f.how with
  | .ask => true
  | .infer => true
  | .pick _ => true
  | _ => false

/-- We know it, but not as it has to be. -/
def Fact.unfit (f : Fact) (v : Value) : Todo :=
  let reason := if f.secret then "it is not what it has to be" else "it is " ++ v.text
  if f.open then .fix f.name reason else .stuck f.name reason

/-- What stands between a line and its being heard and agreed to. -/
def todoLine (f : Fact) (agree : Bool) (s : State) : List Todo :=
  if s.talk.any (fun t => t.line == some f.name && t.hearing == .saying) then [.busy f.name]
  else if (s.question.map fun q => q.fact == f.name).getD false then [.busy f.name]
  else if agree && s.declined.any (fun q => q.fact == f.name && current q.inputs s.known) then
    [.stuck f.name "they said no"]
  else if agree
      && 3 ≤ (s.asked.filter fun q => q.fact == f.name && current q.inputs s.known).length then
    [.stuck f.name "we asked three times and got no clear answer"]
  else [.tell f.name]

/-- The work is being done. A lookup that was started with values that have changed does not count. -/
def running (f : Fact) (s : State) : Bool :=
  s.runs.any fun r =>
    r.fact == f.name && !r.aside && !r.late && (f.acts || current r.inputs s.known)

/-- Work that has failed: why it cannot simply go ahead. -/
def blocked (a : Agent) (f : Fact) (tries : Nat) (s : State) : List Todo :=
  let failed := s.failures.filter fun x => x.fact == f.name
  if f.acts && failed.any (fun x => x.broke) then
    [.stuck f.name "we cannot tell whether it went through, so it must not be done again"]
  else if tries ≤ failed.length then
    [.stuck f.name (((failed.getLast?).map fun x => x.reason).getD "it cannot be done")]
  else
    match failed.find? fun x => !x.broke && !x.again && current (lasting a x.inputs) s.known with
    | some x => [.fix f.name x.reason]
    | none => []

/-- What has to happen before `name` is known. Empty when nothing has to. `fuel` bounds the depth;
the number of facts is always enough, because `needs` has no cycles. -/
def todo (a : Agent) (s : State) : Nat → String → List Todo
  | 0, name => [.stuck name "its needs go round in circles"]
  | fuel + 1, name =>
    match a.find name with
    | none => [.stuck name "there is no such fact"]
    | some f =>
      if f.holds s then [] else
      let stop :=
        match f.how with
        | .run _ _ _ tries _ => if running f s then [.busy name] else blocked a f tries s
        | _ => []
      if !stop.isEmpty then stop else
      let first := f.allNeeds.flatMap fun group =>
        if group.any fun n => n.holds s.known then [] else
        let ways := group.map fun n =>
          match look s.known n.fact, a.find n.fact with
          | some k, some g => [g.unfit k.value]
          | _, _ => todo a s fuel n.fact
        match ways.find? fun way => !way.any Todo.isStuck with
        | some way => way
        | none => ways.head?.getD [.stuck name "it can never be done"]
      if !first.isEmpty then first else
      match f.how with
      | .ask => [.ask name]
      | .infer => [.ask name]
      | .pick _ => [.ask name]
      | .run _ _ _ _ _ => [.start name]
      | .say _ agree _ => todoLine f agree s
      | .know _ => []
      | .given => [.stuck name "only the application can supply it"]

def Agent.depth (a : Agent) : Nat := a.facts.length + 1

def plan (a : Agent) (s : State) (name : String) : List Todo :=
  todo a s a.depth name

/-- What we are working on: the most recent want that can still be had. -/
def focus (a : Agent) (s : State) : List Todo :=
  ((s.wants.map fun w => plan a s w).find? fun way => !way.any Todo.isStuck).getD []

/-- What the model should get from the person. -/
def missing (a : Agent) (s : State) : List String :=
  (focus a s).filterMap Todo.asks

end Penny
