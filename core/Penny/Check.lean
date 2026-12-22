import Penny.Step

/-!
# Checking a configuration

An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of
them, in words for the author. An agent with problems is not started.
-/

namespace Penny

def Line.facts (line : Line) : List String :=
  line.flatMap fun p =>
    match p with
    | .value facts => facts
    | .words _ => []

/-- `fact` can be reached from its own needs. -/
def circular (a : Agent) : Nat → List String → String → Bool
  | 0, _, _ => true
  | fuel + 1, path, name =>
    path.contains name
      || ((a.find name).map fun f => f.needed.any fun fact =>
            circular a fuel (name :: path) fact).getD false

/-- The highest trust the fact can ever have. -/
def Fact.best (f : Fact) : Trust :=
  match f.how with
  | .infer => .assumed
  | .ask => .heard
  | .pick _ => .heard
  | _ => .verified

def needProblems (a : Agent) (f : Fact) : List String :=
  f.allNeeds.flatMap fun group =>
    if group.isEmpty then [f.name ++ " has a need with no way to meet it"]
    else if group.any fun way => way.isEmpty then [f.name ++ " has a need that asks for nothing"]
    else group.flatMap fun way => way.filterMap fun n =>
      match a.find n.fact with
      | none => some (f.name ++ " needs " ++ n.fact ++ ", which does not exist")
      | some g =>
        match g.how with
        | .know _ => some (f.name ++ " needs " ++ n.fact ++ ", but reference text is not something to know first")
        | _ =>
          if g.best.covers n.trust then none
          else some (f.name ++ " needs " ++ n.fact ++ " to be more certain than it can ever be")

/-- How a line can name a fact that is only one way to meet a need. -/
def eitherHint (a : Agent) (f : Fact) (fact : String) : String :=
  let groups := f.allNeeds.filter fun group => 1 < group.length && group.any fun way => way.any fun n => n.fact == fact
  if groups.isEmpty then ""
  else if groups.any fun group => group.any fun way => way.any fun n => a.isSecret n.fact then
    ". Its either has a secret in it, so no line can name that. Put it behind a lookup that is not secret, and name the lookup"
  else ". Use the name of its either in the line"

/-- A line may only use values that are certain to be there when it is spoken, and no secrets. -/
def lineProblems (a : Agent) (f : Fact) (what : String) (line : Line) (more : List String) :
    List String :=
  line.flatMap fun p =>
    match p with
    | .words _ => []
    | .value facts =>
      let sure := facts.any (more.contains ·)
        || f.allNeeds.any fun group =>
            !group.isEmpty && group.all fun way => way.any fun n => facts.contains n.fact
      let label := "{" ++ " or ".intercalate facts ++ "}"
      let why := if facts.any (f.needed.contains ·) then
          ", which it may have to do without" ++ facts.foldl (fun hint x => if hint.isEmpty then eitherHint a f x else hint) ""
        else ", which it does not need"
      (if sure then [] else ["the " ++ what ++ " of " ++ f.name ++ " uses " ++ label ++ why])
      ++ facts.filterMap fun fact =>
          match a.find fact with
          | some g =>
            if g.secret then
              some ("the " ++ what ++ " of " ++ f.name ++ " says {" ++ fact ++ "}, which is secret")
            else none
          | none =>
            if sure then
              some ("the " ++ what ++ " of " ++ f.name ++ " says {" ++ fact ++ "}, which does not exist")
            else none

/-- The exact words that the engine may say for a fact. -/
def Fact.lines (f : Fact) : List Line :=
  match f.how with
  | .run w => [w.wait, w.done]
  | .say line => [line]
  | .confirm line _ => [line]
  | _ => []

/-- What a yes covers has to be said: whatever the person told us or picked, or the model worked out,
and the work uses. -/
def consentProblems (a : Agent) (f : Fact) (line : Line) : List String :=
  f.needed.filterMap fun fact =>
    match a.find fact with
    | none => none
    | some g =>
      if !g.open || g.secret || (Line.facts line).contains fact then none
      else some (f.name ++ " asks for a yes without mentioning {" ++ fact ++ "}"
        ++ eitherHint a f fact)

/-- The yes has to be about everything that the work is done with. -/
def coverProblems (a : Agent) (f : Fact) : List String :=
  (f.needed.filterMap a.find).flatMap fun c =>
    if !c.confirms then []
    else f.needed.filterMap fun fact =>
      if fact == c.name || c.needed.contains fact then none
      else some (f.name ++ " needs " ++ fact ++ ", which " ++ c.name ++ " is not about")

def workProblems (a : Agent) (f : Fact) (w : Work) : List String :=
  lineProblems a f "wait line" w.wait []
    ++ lineProblems a f "done line" w.done [f.name]
    ++ (if w.tries == some 0 then [f.name ++ " may never be tried"] else [])
    ++ (if w.limit == some 0 then [f.name ++ " has no time to finish"] else [])
    ++ (if w.act || w.done.isEmpty then []
        else [f.name ++ " only looks something up, so it has no done line"])
    ++ coverProblems a f
    ++ (w.changes.getD []).filterMap fun x =>
        if (a.find x).isSome then none
        else some (f.name ++ " changes " ++ x ++ ", which does not exist")

def emptyLine (f : Fact) (line : Line) : List String :=
  if line.isEmpty then [f.name ++ " has nothing to say"] else []

def howProblems (a : Agent) (f : Fact) : List String :=
  match f.how with
  | .run w => workProblems a f w
  | .say line => lineProblems a f "line" line [] ++ emptyLine f line
  | .confirm line _ =>
    lineProblems a f "confirm line" line [] ++ emptyLine f line ++ consentProblems a f line
  | .pick list =>
    match a.find list with
    | none => []
    | some g =>
      -- Whether something is on a secret list could be found out by trying.
      (if g.secret then [f.name ++ " picks from " ++ list ++ ", which is secret"] else [])
      ++ match g.how with
        | .run _ => []
        | .given => []
        | _ => [f.name ++ " picks from " ++ list ++ ", which is not something the application supplies"]
  | .given =>
    if f.needs.isEmpty then []
    else [f.name ++ " comes from the application, so it cannot need anything"]
  | _ => []

def twice (names : List String) : List String :=
  names.filter fun n => 1 < (names.filter fun m => m == n).length

def Agent.problems (a : Agent) : List String :=
  let names := a.facts.map fun f => f.name
  (twice names).map (fun n => n ++ " is defined more than once")
    ++ (a.can ++ a.always).filterMap (fun n =>
        if names.contains n then none else some (n ++ " does not exist"))
    ++ (if (twice names).isEmpty then a.facts.filterMap (fun f =>
          if circular a a.depth [] f.name then some (f.name ++ " needs itself") else none) else [])
    ++ a.facts.flatMap (needProblems a)
    ++ a.facts.flatMap (howProblems a)
    ++ (if a.pace.limit == 0 then ["the time limit must be more than zero"] else [])

end Penny
