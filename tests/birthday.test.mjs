import test from 'node:test';
import assert from 'node:assert/strict';
import {validBirthday} from '../backend/supabase/functions/register-customer/birthday.js';

test('registration accepts real calendar dates through today',()=>{
 for(const value of ['2000-02-29','2024-02-29','2025-01-01'])
  assert.equal(validBirthday(value,'2025-01-01'),true,value);
 for(const value of ['1900-02-29','2023-02-29','2024-04-31','2024-00-01','2024-13-01',
  '2024-01-00','0000-01-01','2024-1-1','2025-01-02','2024-01-01T00:00:00Z'])
  assert.equal(validBirthday(value,'2025-01-01'),false,value);
});
