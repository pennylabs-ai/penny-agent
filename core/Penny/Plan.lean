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
  /-- Only the application can supply it, perhaps once the person has done something. -/
  | outside (fact : String)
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

def Todo.isStart : Todo → Bool
  | .start _ => true
  | _ => false

/-- It did not work out. -/
def Todo.isFix : Todo → Bool
  | .fix _ _ => true
  | _ => false

/-- Something that is known has to change first, or it depends on more than this conversation. -/
def Todo.isDetour : Todo → Bool
  | .fix _ _ => true
  | .outside _ => true
  | _ => false

/-- What it asks for, if it is a job for the model. -/
def Todo.asks : Todo → Option String
  | .ask fact => some fact
  | .outside fact => some fact
  | .fix fact _ => some fact
  | _ => none

/-- What is not there, and cannot be found or done by us alone. -/
def Todo.lacks : Todo → Option String
  | .ask fact => some fact
  | .outside fact => some fact
  | .fix fact _ => some fact
  | .stuck fact _ => some fact
  | _ => none

/-- The fact is known, or, for reference text, may be used. -/
def Fact.holds (f : Fact) (s : State) : Bool :=
  match f.how with
  | .know _ => f.ready s.known
  | _ => (look s.known f.name).isSome

/-- What was given for something, without what becomes something else by itself: that is no reason to do
it, or to ask for it, again. -/
def lasting (a : Agent) (roots : List Input) : List Input :=
  roots.filter fun i => !((a.find i.fact).map fun f => f.drifts).getD false

/-- A lookup may come out differently as soon as anything that it uses is different. But work that changes
something is not tried again because a lookup or the application says something else now. -/
def Failure.stands (x : Failure) (a : Agent) (w : Work) (known : List Known) : Bool :=
  !x.broke && !x.again
    && current (if w.act then lasting a x.roots else x.inputs) known

/-- We know it, but not as it has to be. -/
def Fact.unfit (f : Fact) (v : Value) : Todo :=
  if f.open then .fix f.name (if f.secret then "that will not do" else "it cannot be " ++ v.text)
  else .stuck f.name (if f.secret then "it is not what it has to be" else "it is " ++ v.text)

/-- They said no to this. It is no other question because a lookup or the application says something else
now. -/
def refusedLine (a : Agent) (f : Fact) (s : State) : Bool :=
  s.declined.any fun q => q.fact == f.name && current (lasting a q.roots) s.known

/-- We have asked for this three times. -/
def wornLine (a : Agent) (f : Fact) (s : State) : Bool :=
  3 ≤ (s.asked.filter fun q => q.fact == f.name && current (lasting a q.roots) s.known).length

/-- What stands between a line and its being heard and, if it is a question, agreed to. -/
def todoLine (a : Agent) (f : Fact) (s : State) : List Todo :=
  if s.talk.any (fun t => t.line == some f.name && t.hearing == .saying) then [.busy f.name]
  else if (s.question.map fun q => q.fact == f.name).getD false then [.busy f.name]
  else if f.confirms && refusedLine a f s then [.stuck f.name "they said no"]
  else if f.confirms && wornLine a f s then
    [.stuck f.name "we asked three times and got no clear answer"]
  else [.tell f.name]

/-- The work is being done. A lookup that was started with values that have changed does not count. -/
def running (f : Fact) (s : State) : Bool :=
  s.runs.any fun r =>
    r.fact == f.name && !r.aside && !r.late && (f.acts || current r.inputs s.known)

/-- The attempts that count against the limit. If the author gave one, a "no" counts too, and so
does work that is still on its way, or else several at once could get around it. If not, what-ifs that
came to nothing count only against another what-if (`aside`). -/
def attempts (f : Fact) (w : Work) (aside : Bool) (s : State) : Nat :=
  let failed := s.failures.filter fun x => x.fact == f.name
  if w.tries.isSome then
    failed.length + (s.runs.filter fun r => r.fact == f.name && !r.late).length
  else (failed.filter fun x => x.broke && (aside || !x.aside)).length

def Work.limitOfTries (w : Work) : Nat := w.tries.getD 3

/-- Work that has failed: why it cannot simply go ahead. -/
def blocked (a : Agent) (f : Fact) (w : Work) (s : State) : List Todo :=
  let failed := s.failures.filter fun x => x.fact == f.name
  if w.act && failed.any (fun x => x.broke) then
    [.stuck f.name "something went wrong while it was being done, and nobody can tell whether it was done or not. Say exactly that. It must not be done again"]
  else if w.limitOfTries ≤ attempts f w false s then
    if failed.length < w.limitOfTries then [.busy f.name]
    else [.stuck f.name (((failed.getLast?).map fun x => x.reason).getD "it cannot be done")]
  else
    match failed.find? fun x => x.stands a w s.known with
    | some x => [.fix f.name x.reason]
    | none => []

/-- Why nothing needs to be planned for work: it is being done, or it cannot be done. -/
def settledWork (a : Agent) (f : Fact) (s : State) : List Todo :=
  match f.how with
  | .run w => if running f s then [.busy f.name] else blocked a f w s
  | _ => []

/-- The last thing to do for `f`, once everything it needs is there. -/
def finalStep (a : Agent) (f : Fact) (s : State) : List Todo :=
  match f.how with
  | .ask => [.ask f.name]
  | .infer => [.ask f.name]
  | .pick _ => [.ask f.name]
  | .run _ => [.start f.name]
  | .say _ => todoLine a f s
  | .confirm _ _ => todoLine a f s
  | .know _ => []
  | .given => [.outside f.name]

/-- The first way to `name` that is open, or else the first that is not hopeless, or else the
first. Nobody is asked to change what they said while another way will do. -/
def bestWay (name : String) (ways : List (List Todo)) : List Todo :=
  match ways.find? fun way => !way.any fun t => t.isStuck || t.isDetour with
  | some way => way
  | none =>
    match ways.find? fun way => !way.any Todo.isStuck with
    | some way => way
    | none => ways.head?.getD [.stuck name "it can never be done"]

/-- In all that `f` needs there is only one way that has to do with `fact`. The question for a yes does not
count: everything is in it. -/
def Fact.telling (f : Fact) (a : Agent) (fact : String) : Bool :=
  ((f.allNeeds.flatMap fun group => group).filter fun way =>
    a.covers fact way && !way.any fun n => a.isConfirm n.fact).length == 1

/-- The ways of a group, the one that they are on first: what they told us last, or were asked for, is
good for no other. -/
def sorted (a : Agent) (f : Fact) (s : State) (group : List Way) : List Way :=
  if group.length < 2 then group else
  match s.leaning.find? fun fact => group.any (a.covers fact) && f.telling a fact with
  | none => group
  | some fact => group.filter (a.covers fact) ++ group.filter fun way => !a.covers fact way

/-- What has to happen before `name` is known. Empty when nothing has to. `fuel` bounds the depth;
the number of facts is always enough, because `needs` has no cycles. -/
def todo (a : Agent) (s : State) : Nat → String → List Todo
  | 0, name => [.stuck name "its needs go round in circles"]
  | fuel + 1, name =>
    match a.find name with
    | none => [.stuck name "there is no such fact"]
    | some f =>
      if f.holds s then [] else
      let stop := settledWork a f s
      if !stop.isEmpty then stop else
      let first := f.allNeeds.flatMap fun group =>
        if group.any fun way => way.all fun n => n.holds s.known then [] else
        bestWay name ((sorted a f s group).map fun way => way.flatMap fun n =>
          if n.holds s.known then [] else
          match look s.known n.fact, a.find n.fact with
          | some k, some g => [g.unfit k.value]
          | _, _ => todo a s fuel n.fact)
      if !first.isEmpty then first else finalStep a f s

/-- Everything that has to happen next for `name`, each thing once. -/
def plan (a : Agent) (s : State) (name : String) : List Todo :=
  (todo a s a.depth name).foldl (fun all t => if all.any fun x => x == t then all else all ++ [t]) []

/-- What is not there of all that their wants need, but for a yes: that is theirs to give, whatever the
application reports. -/
def lacking (a : Agent) (s : State) : List String :=
  (s.wants.flatMap fun w => (plan a s w).filterMap Todo.lacks).filter fun x => !a.isConfirm x

/-- It was lacking, and since the application reported something it is not. -/
def arrived (a : Agent) (s : State) : List String :=
  let left := lacking a s
  s.lacked.filter fun x => !left.contains x

/-- What we are working on: the most recent want that can still be had. -/
def focus (a : Agent) (s : State) : List Todo :=
  ((s.wants.map fun w => plan a s w).find? fun way => !way.any Todo.isStuck).getD []

/-- What the model should get from the person. -/
def missing (a : Agent) (s : State) : List String :=
  (focus a s).filterMap Todo.asks

/-- What we are waiting for in order to go on with something they want. -/
def awaited (a : Agent) (s : State) (fact : String) : Bool :=
  s.wants.any fun w => (plan a s w).any fun x => x == .busy fact

/-- They will not say yes to it, for now. That does not have to wait until everything else is there, which
may be out of date by now. -/
def refused (a : Agent) (s : State) (want : String) : List String :=
  let own := (((a.find want).map fun f => f.needed).getD []).filterMap a.find
  ((own.filter fun f => f.confirms).flatMap fun f => todoLine a f s) ++ plan a s want |>.filterMap fun t =>
    match t with
    | .stuck fact _ => if a.isConfirm fact then some fact else none
    | _ => none

end Penny
