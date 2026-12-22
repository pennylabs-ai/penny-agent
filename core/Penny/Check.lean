import Penny.Step

/-!
# Checking a configuration

An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of
them, in words for the author. An agent with problems is not started.
-/

namespace Penny

def Line.facts (line : Line) : List String :=
  line.filterMap fun p =>
    match p with
    | .value fact => some fact
    | .words _ => none

/-- `fact` can be reached from its own needs. -/
def circular (a : Agent) : Nat → List String → String → Bool
  | 0, _, _ => true
  | fuel + 1, path, name =>
    path.contains name
      || ((a.find name).map fun f => f.allNeeds.any fun group =>
            group.any fun n => circular a fuel (name :: path) n.fact).getD false

/-- The highest trust the fact can ever have. -/
def Fact.best (f : Fact) : Trust :=
  match f.how with
  | .infer => .assumed
  | .ask => .heard
  | .pick _ => .heard
  | _ => .verified

def Fact.needed (f : Fact) : List String :=
  f.allNeeds.flatMap fun group => group.map fun n => n.fact

def needProblems (a : Agent) (f : Fact) : List String :=
  f.allNeeds.flatMap fun group =>
    if group.isEmpty then [f.name ++ " has a need with no way to meet it"]
    else group.filterMap fun n =>
      match a.find n.fact with
      | none => some (f.name ++ " needs " ++ n.fact ++ ", which does not exist")
      | some g =>
        match g.how with
        | .know _ => some (f.name ++ " needs " ++ n.fact ++ ", but reference text is not something to know first")
        | _ =>
          if g.best.covers n.trust then none
          else some (f.name ++ " needs " ++ n.fact ++ " to be more certain than it can ever be")

/-- A line may only use values that are certain to be there when it is spoken. -/
def lineProblems (f : Fact) (what : String) (line : Line) (more : List String) : List String :=
  let sure := more ++ f.allNeeds.filterMap fun group =>
    match group with
    | [n] => some n.fact
    | _ => none
  (Line.facts line).filterMap fun fact =>
    if sure.contains fact then none
    else some ("the " ++ what ++ " of " ++ f.name ++ " uses {" ++ fact ++ "}, which it does not need")

def Agent.howOf (a : Agent) (fact : String) : Option How :=
  (a.find fact).map fun f => f.how

/-- What a yes covers has to be said: whatever the person told us or picked, and the work uses. -/
def consentProblems (a : Agent) (f : Fact) (line : Line) : List String :=
  f.needed.filterMap fun fact =>
    match a.howOf fact with
    | some .ask =>
      if (Line.facts line).contains fact then none
      else some (f.name ++ " asks for a yes without mentioning {" ++ fact ++ "}")
    | some (.pick _) =>
      if (Line.facts line).contains fact then none
      else some (f.name ++ " asks for a yes without mentioning {" ++ fact ++ "}")
    | _ => none

def howProblems (a : Agent) (f : Fact) : List String :=
  match f.how with
  | .run act wait done tries changes =>
    lineProblems f "wait line" wait []
      ++ lineProblems f "done line" done [f.name]
      ++ (if tries == 0 then [f.name ++ " may never be tried"] else [])
      ++ (if act || done.isEmpty then [] else [f.name ++ " only looks something up, so it has no done line"])
      ++ (changes.getD []).filterMap fun x =>
          if (a.find x).isSome then none
          else some (f.name ++ " changes " ++ x ++ ", which does not exist")
  | .say line agree _ =>
    lineProblems f "line" line []
      ++ (if line.isEmpty then [f.name ++ " has nothing to say"] else [])
      ++ (if agree then consentProblems a f line else [])
  | .pick list =>
    match a.howOf list with
    | some (.run _ _ _ _ _) => []
    | some .given => []
    | _ => [f.name ++ " picks from " ++ list ++ ", which is not something the application supplies"]
  | .given => if f.needs.isEmpty then [] else [f.name ++ " comes from the application, so it cannot need anything"]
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
