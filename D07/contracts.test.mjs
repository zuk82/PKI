import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,validate,delta} from './baseline.mjs'
import {fits,claim} from './core.mjs'
import worker from './worker.mjs'
test('OFF cannot be overridden',async()=>{
  assert.equal(worker.scheduled({}, {MODE:'AUTO'}),'OFF')
  assert.equal(worker.fetch().status,404)
})
test('parser rejects duplicate keys including escaped aliases, size, depth and schema drift',()=>{
  for(const raw of ['{"x":1,"x":2}',String.raw`{"x":1,"\u0078":2}`,'['.repeat(9)+']'.repeat(9),' '.repeat(65537)+'{}'])
    assert.throws(()=>parse(raw))
  assert.throws(()=>validate('balance','{"balance":"2","subject":"a","version":1}','a'))
  assert.throws(()=>delta([{id:'a'},{id:'a'}],null,false))
})
test('shared headroom and generic single claim',()=>{
  assert.ok(fits(79724,100000,276))
  assert.ok(!fits(79725,100000,276))
  const s={used:[]}, task={id:'registration',attempt:'NONE'}
  assert.ok(claim(s,task,['phase']))
  assert.ok(!claim({...s,effect:null},{...task,attempt:'NONE'},['phase']))
})
