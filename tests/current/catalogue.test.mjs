import test from 'node:test';
import assert from 'node:assert/strict';
import { defineAction, defineOutputs } from '@incrementa/core';
import { createGame, createCatalogueGame, explainCatalogueProduction, resourceOutput } from '@incrementa/mechanics';

const base = { id: 'catalogueTest', rulesVersion: '1' };
const res = (id, initialAmount, stock) => ({ id, initialAmount, ...(stock ? {stock} : {}) });
const credit = (resourceId, amount) => ({ resourceId, amount });
const producer = (id, resourceId, amountPerSecondPerUnit) => ({ id, initialOwned: '1', production: {
  type: 'continuous', outputs: [{ target: {type:'resource',id:resourceId}, amountPerSecondPerUnit }],
} });
const dispatch = (engine, state, id, input, at = state.time) => engine.dispatch(state, id, input, at);
const copy = obj => JSON.parse(JSON.stringify(obj));

test('the stock limit applies to continuous production, ordinary outputs, and saves', () => {
  const limits = { capacity:'100', overflow:'clip' };
  const definition = { ...base, resources:[res('coin','95',limits)], producers:[producer('press','coin','10')] };
  const outputs = defineOutputs()({ coin: resourceOutput({resourceId:'coin'}) });
  const action = defineAction({ id:'award', input:{parse:x=>x}, run: ctx => [{
    type:'award', data:outputs.for(ctx).coin('10'),
  }] });
  const engine = createGame(definition, {extensions:[{id:'awards',actions:[action]}]});
  const state = engine.createState();
  assert.equal(engine.advanceTo(state,1000).state.resources.coin,'100');
  assert.deepEqual(engine.dispatch(state,'award',{}).events[0].data,{accepted:'5',discarded:'5'});
  assert.equal(state.resources.coin,'95');
  assert.throws(()=>engine.parseState({...state,resources:{coin:'101'}}), /stock exceeds capacity/);
  assert.throws(()=>createGame({...base,resources:[res('coin','101',limits)]}), /initial stock exceeds capacity/);
  const strictProducer = { ...producer('press','coin','10'), purchase: { costs:[credit('coin','1')], scaling:{type:'geometric',factor:'1'} } };
  const strict = createGame({...definition,resources:[res('coin','95',{capacity:'100',overflow:'reject'})],producers:[strictProducer]},
    {extensions:[{id:'awards',actions:[action]}]});
  const strictState = strict.createState();
  assert.throws(()=>strict.dispatch(strictState,'award',{}), {code:'OUTPUT_FULL'});
  // Even an explicitly rejecting stock clips passive production; an action
  // can first advance across a long idle period then consume that stock.
  const recovered = strict.dispatch(strictState,'producer.buy',{producerId:'press',quantity:1},100_000).state;
  assert.equal(recovered.resources.coin,'99');
  assert.equal(recovered.time,100_000);
  assert.equal(strictState.resources.coin,'95');
});

test('reservation is one debit; deadlines finish in sequence, including after reload and split catches', () => {
  const definition = {...base,resources:[res('ore','10'),res('coin','95',{capacity:'100'})],producers:[producer('press','coin','2')]};
  const engine = createCatalogueGame(definition, {maxJobs:2,recipes:[{
    id:'smelt',durationMs:1000,costs:[credit('ore','3')],outputs:[credit('coin','2')],
  }]});
  let state = engine.createState(20_000);
  state = dispatch(engine,state,'recipe.start',{recipeId:'smelt'}).state;
  state = dispatch(engine,state,'recipe.start',{recipeId:'smelt'}).state;
  assert.equal(state.resources.ore,'4');
  assert.equal(state.extension.clock.queue.length,2);
  assert.equal(engine.availability(state,'recipe.start',{recipeId:'smelt'}).code,'JOB_LIMIT');
  const before = engine.advanceTo(engine.parseState(copy(state)),20_999);
  assert.equal(before.events.length,0);
  assert.equal(before.state.extension.jobs.length,2);
  const whole = engine.advanceTo(state,22_000), split = engine.advanceTo(before.state,22_000);
  assert.deepEqual(whole.state.resources,{ore:'4',coin:'100'});
  assert.deepEqual(whole.state.extension,split.state.extension);
  assert.deepEqual(whole.state.resources,split.state.resources);
  assert.deepEqual(whole.events.filter(e=>e.type==='recipe.completed').map(e=>[e.data.jobId,e.data.time]),[
    ['job-0','21000'],['job-1','21000'],
  ]);
  assert.deepEqual(whole.events.filter(e=>e.type==='stock.credited').map(e=>e.data.accepted),['2','1']);
  assert.equal(whole.state.extension.jobs.length,0);
  assert.throws(()=>engine.parseState({...copy(state),extension:{...copy(state).extension,clock:{...state.extension.clock,queue:[]}}}), /one future deadline/);
});

test('rejecting the second output keeps all outputs uncredited and does not freeze logical time', () => {
  const engine = createCatalogueGame({...base,resources:[res('wood','4'),res('stone','0'),res('shard','5',{capacity:'5',overflow:'reject'})]}, {
    recipes:[{id:'cut',durationMs:1500,costs:[credit('wood','2')],outputs:[credit('stone','2'),credit('shard','2')]}],
    research:[{id:'clear',levels:[{costs:[credit('shard','2')]}]}],
  });
  const start = engine.createState(), run = dispatch(engine,start,'recipe.start',{recipeId:'cut'}).state;
  const blocked = engine.advanceTo(run,3000);
  assert.equal(blocked.state.time,3000);
  assert.deepEqual(blocked.state.resources,{wood:'2',stone:'0',shard:'5'});
  assert.deepEqual(blocked.events.map(e=>e.type),['recipe.blocked']);
  const claim = {jobId:'job-0'};
  assert.equal(engine.availability(blocked.state,'recipe.claim',claim).code,'OUTPUT_FULL');
  const clear = dispatch(engine,blocked.state,'research.levelUp',{researchId:'clear'}).state;
  const finished = dispatch(engine,clear,'recipe.claim',claim).state;
  assert.deepEqual(finished.resources,{wood:'2',stone:'2',shard:'5'});
  assert.equal(finished.extension.jobs.length,0);
  assert.equal(engine.availability(finished,'recipe.claim',claim).code,'JOB_NOT_BLOCKED');
});

test('seeded loot persists RNG and item identity; rejected grants leave cost and cursor unchanged', () => {
  const engine = createCatalogueGame({...base,resources:[res('ticket','10'),res('coin','1',{capacity:'1',overflow:'reject'})],
    collectibles:[{id:'badge',modifiers:[]}],initialItems:[{id:'loot-0',definitionId:'badge'}]}, {
    seed:'repeatable',loot:[
      {id:'bag',costs:[credit('ticket','1')],choices:[{type:'collectible',weight:1,collectibleId:'badge'}]},
      {id:'full',costs:[credit('ticket','1')],choices:[{type:'resource',weight:1,resourceId:'coin',amount:'1'}]},
    ],
  });
  const start=engine.createState();
  const first=dispatch(engine,start,'loot.open',{tableId:'bag'});
  assert.equal(first.events[0].data.instanceId,'loot-1');
  const after = engine.parseState(copy(first.state));
  const expected=dispatch(engine,first.state,'loot.open',{tableId:'bag'});
  assert.deepEqual(dispatch(engine,after,'loot.open',{tableId:'bag'}),expected);
  assert.equal(expected.state.extension.random.cursor,2);
  assert.throws(()=>dispatch(engine,after,'loot.open',{tableId:'full'}), {code:'OUTPUT_FULL'});
  assert.equal(after.extension.random.cursor,1);
  assert.equal(after.resources.ticket,'9');
});

test('research starts affecting only the following interval; prestige resets defined facts and preserves earned loot/RNG', () => {
  const bonus = {target:{kind:'producer',id:'press',stat:'outputMultiplier'},operation:'add',value:'1'};
  const engine=createCatalogueGame({...base,resources:[res('coin','0'),res('legacy','0',{capacity:'1'})],producers:[producer('press','coin','2')],
    collectibles:[{id:'badge',modifiers:[]}]}, {
    research:[{id:'improve',levels:[{costs:[credit('coin','1')],modifiers:[bonus]},{costs:[],modifiers:[bonus]}]}],
    loot:[{id:'bag',costs:[],choices:[{type:'collectible',weight:1,collectibleId:'badge'}]}],
    prestige:{requirement:credit('coin','5'),reward:credit('legacy','1')},
  });
  const start=engine.createState();
  const researched=dispatch(engine,start,'research.levelUp',{researchId:'improve'},1000).state;
  assert.equal(researched.resources.coin,'1');
  assert.equal(explainCatalogueProduction(engine.definition,researched,'press').value,'2');
  const double=dispatch(engine,researched,'research.levelUp',{researchId:'improve'},2000).state;
  assert.equal(double.resources.coin,'5');
  assert.equal(explainCatalogueProduction(engine.definition,double,'press').value,'3');
  assert.equal(engine.availability(double,'research.levelUp',{researchId:'improve'}).code,'RESEARCH_MAX_LEVEL');
  const loot=dispatch(engine,double,'loot.open',{tableId:'bag'}).state;
  const reset=dispatch(engine,loot,'prestige.perform',{}).state;
  assert.equal(reset.extension.research.improve,0);
  assert.equal(reset.resources.coin,'0');
  assert.equal(reset.resources.legacy,'1');
  assert.deepEqual(reset.extension.random,loot.extension.random);
  assert.deepEqual(reset.items,loot.items);
  const earned=engine.advanceTo(reset,5000).state;
  assert.equal(engine.availability(earned,'prestige.perform',{}).code,'OUTPUT_FULL');
  assert.equal(earned.resources.coin,'6');
});

test('season boundaries, reserved completions and bounded automatic buys compose in stable epoch order', () => {
  const modifier = (value) => ({target:{kind:'producer',id:'press',stat:'outputMultiplier'},operation:'multiply',value});
  const engine = createCatalogueGame({...base,resources:[res('coin','0')],producers:[{
    ...producer('press','coin','2'), purchase:{ costs:[credit('coin','3')], scaling:{type:'geometric',factor:'2'} },
  }]}, {
    seasons:[
      {id:'early',startAtMs:0,endAtMs:1000,modifiers:[modifier('2')]},
      {id:'late',startAtMs:1000,endAtMs:2000,modifiers:[modifier('3')]},
    ],
    autobuyers:[
      {id:'alpha',producerId:'press',firstAttemptAtMs:1000,intervalMs:1000,maxAttempts:1},
      {id:'beta',producerId:'press',firstAttemptAtMs:1000,intervalMs:1000,maxAttempts:2},
    ],
    recipes:[{id:'purse',durationMs:1000,costs:[],outputs:[credit('coin','2')]}],
  });
  const start = engine.createState(20_000);
  assert.equal(explainCatalogueProduction(engine.definition,start,'press').value,'2');
  const prepared = dispatch(engine,start,'recipe.start',{recipeId:'purse'}).state;
  const before = engine.advanceTo(prepared,20_999);
  assert.equal(before.events.length,0);
  const boundary = engine.advanceTo(before.state,21_000);
  assert.equal(boundary.state.resources.coin,'3');
  assert.equal(explainCatalogueProduction(engine.definition,boundary.state,'press').value,'3');
  assert.deepEqual(boundary.events.map(e=>e.type),[
    'season.ended','season.started','stock.credited','recipe.completed',
    'producer.purchased','autobuyer.attempted','autobuyer.completed','autobuyer.attempted',
  ]);
  assert.deepEqual(boundary.events.filter(e=>e.type==='autobuyer.attempted').map(e=>[e.data.autobuyerId,e.data.result]),[
    ['alpha','BOUGHT'],['beta','INSUFFICIENT_RESOURCES'],
  ]);
  const loaded = engine.parseState(copy(boundary.state));
  const split = engine.advanceTo(loaded,23_000);
  const all = engine.advanceTo(prepared,23_000);
  assert.deepEqual(all.events,[...boundary.events,...split.events]);
  assert.deepEqual(split.state.resources,{coin:'15'});
  assert.deepEqual(split.state.extension,all.state.extension);
  assert.deepEqual(split.state.producers,all.state.producers);
  assert.deepEqual(split.state.extension.autobuyers,{alpha:1,beta:2});
  assert.equal(explainCatalogueProduction(engine.definition,split.state,'press').value,'1');
  assert.deepEqual(engine.advanceTo(split.state,1_000_000).events,[]);
  assert.equal(split.state.extension.clock.queue.length,0);
  const tampered = copy(boundary.state);
  tampered.extension.clock.queue.find(x=>x.value==='auto-1').at++;
  assert.throws(()=>engine.parseState(tampered), /clock/);
});

test('catalogue rejects overlapping seasons, unpurchasable targets and unbounded attempt budgets', () => {
  const definition={...base,resources:[res('coin','0')],producers:[producer('press','coin','1')]};
  assert.throws(()=>createCatalogueGame(definition,{seasons:[
    {id:'early',startAtMs:0,endAtMs:2000,modifiers:[]},
    {id:'late',startAtMs:1000,endAtMs:3000,modifiers:[]},
  ]}), /non-overlapping window/);
  const auto={id:'bad',producerId:'press',firstAttemptAtMs:1,intervalMs:1,maxAttempts:500};
  assert.throws(()=>createCatalogueGame(definition,{autobuyers:[auto]}), /purchasable producer/);
  assert.throws(()=>createCatalogueGame(definition,{autobuyers:[{...auto,maxAttempts:501}]}));
});
