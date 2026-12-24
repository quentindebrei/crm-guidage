/* Lancement : en ligne (Supabase) si configuré, sinon local. */
poserSelecteur();
if (NUAGE) demarrerNuage(); else demarrer();
