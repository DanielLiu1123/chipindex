export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.5'
  }
  public: {
    Tables: {
      buy_in: {
        Row: {
          amount: number
          created_at: string
          deleted_at: string | null
          id: string
          player_id: string
          session_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          player_id: string
          session_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          player_id?: string
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'buy_in_player_id_fkey'
            columns: ['player_id']
            isOneToOne: false
            referencedRelation: 'player'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'buy_in_session_id_fkey'
            columns: ['session_id']
            isOneToOne: false
            referencedRelation: 'session'
            referencedColumns: ['id']
          },
        ]
      }
      group: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      group_player: {
        Row: {
          created_at: string
          deleted_at: string | null
          group_id: string
          id: string
          player_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          group_id: string
          id?: string
          player_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          group_id?: string
          id?: string
          player_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      player: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      session: {
        Row: {
          buy_in_unit: number | null
          created_at: string
          date: string
          deleted_at: string | null
          description: string | null
          ended_at: string | null
          exchange_rate: number | null
          group_id: string
          id: string
          started_at: string | null
          status: string
          revision: number
          updated_at: string
        }
        Insert: {
          buy_in_unit?: number | null
          created_at?: string
          date: string
          deleted_at?: string | null
          description?: string | null
          ended_at?: string | null
          exchange_rate?: number | null
          group_id: string
          id?: string
          started_at?: string | null
          status?: string
          revision?: number
          updated_at?: string
        }
        Update: {
          buy_in_unit?: number | null
          created_at?: string
          date?: string
          deleted_at?: string | null
          description?: string | null
          ended_at?: string | null
          exchange_rate?: number | null
          group_id?: string
          id?: string
          started_at?: string | null
          status?: string
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      session_participant: {
        Row: {
          created_at: string
          deleted_at: string | null
          final_chips: number | null
          id: string
          player_id: string
          session_id: string
          settled_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          final_chips?: number | null
          id?: string
          player_id: string
          session_id: string
          settled_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          final_chips?: number | null
          id?: string
          player_id?: string
          session_id?: string
          settled_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'session_participant_player_id_fkey'
            columns: ['player_id']
            isOneToOne: false
            referencedRelation: 'player'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'session_participant_session_id_fkey'
            columns: ['session_id']
            isOneToOne: false
            referencedRelation: 'session'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      chipindex_results: {
        Row: Pick<Tables<'session'>, 'group_id' | 'status' | 'date' | 'ended_at' | 'description' | 'exchange_rate'> & {
          session_id: string; player_id: string; final_chips: number | null
          total_buyin: number; buy_in_count: number; chips: number; is_pog: boolean
        }
        Relationships: []
      }
      chipindex_standings: {
        Row: Tables<'player'> & {
          group_id: string; total_chips: number; total_yuan: number
          sessions_played: number; wins: number; pog_count: number
        }
        Relationships: []
      }
      chipindex_sessions: {
        Row: Pick<Tables<'session'>, 'group_id' | 'id' | 'date' | 'description' | 'status' | 'exchange_rate' | 'started_at' | 'ended_at'> & {
          player_count: number
          winners: { player_id: string; name: string }[]
          session_entries: { player_id: string; chips: number }[]
        }
        Relationships: []
      }
      chipindex_session_list: {
        Row: Omit<ViewRow<'chipindex_sessions'>, 'session_entries' | 'started_at' | 'ended_at'> & {
          position: number
        }
        Relationships: []
      }
      chipindex_player_results: {
        Row: Omit<ViewRow<'chipindex_results'>, 'status'>
        Relationships: []
      }
      chipindex_history: {
        Row: {
          group_id: string
          standings: Omit<ViewRow<'chipindex_standings'>, 'group_id'>[]
          sessions: Pick<ViewRow<'chipindex_sessions'>, 'id' | 'date' | 'ended_at' | 'exchange_rate' | 'session_entries'>[]
        }
        Relationships: []
      }
      chipindex_versioned_snapshot: {
        Row: ViewRow<'chipindex_snapshot'> & { revision: number }
        Relationships: []
      }
      chipindex_snapshot: {
        Row: Omit<Tables<'session'>, 'updated_at' | 'deleted_at' | 'revision'> & {
          participants: (Pick<Tables<'session_participant'>, 'id' | 'player_id' | 'created_at' | 'settled_at' | 'final_chips'> & { name: string | null })[]
          buy_ins: Pick<Tables<'buy_in'>, 'id' | 'player_id' | 'amount' | 'created_at'>[]
        }
        Relationships: []
      }
    }
    Functions: {
      chipindex_create_player: {
        Args: { g: string; player_name: string }
        Returns: { player: Tables<'player'>; group_player: Tables<'group_player'> }
      }
      chipindex_directory: {
        Args: { g: string; excluded: string | null }
        Returns: Array<Tables<'player'> & {
          recent_activity: { joined_at: string; latest_started_at: string | null; latest_import_date: string | null }
        }>
      }
      chipindex_command: {
        Args: { g: string; s: string | null; op: string; body: Json; request_id_in: string | null; expected_revision: number | null }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type ViewRow<Name extends keyof Database['public']['Views']> =
  Database['public']['Views'][Name]['Row']

export type Tables<TableName extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][TableName]['Row']

export type TablesInsert<TableName extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][TableName]['Insert']

export type TablesUpdate<TableName extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][TableName]['Update']
