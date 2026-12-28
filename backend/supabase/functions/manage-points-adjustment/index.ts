import {createClient} from 'npm:@supabase/supabase-js@2.121.0';
import {makeHandler} from './handler.mjs';
Deno.serve(makeHandler(createClient, name=>Deno.env.get(name)));
