export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      body_measurements: {
        Row: {
          created_at: string
          date: string
          hip: number | null
          id: string
          neck: number | null
          updated_at: string
          updated_by: string | null
          updated_role: Database["public"]["Enums"]["app_role"] | null
          waist: number | null
          weight: number | null
        }
        Insert: {
          created_at?: string
          date: string
          hip?: number | null
          id?: string
          neck?: number | null
          updated_at?: string
          updated_by?: string | null
          updated_role?: Database["public"]["Enums"]["app_role"] | null
          waist?: number | null
          weight?: number | null
        }
        Update: {
          created_at?: string
          date?: string
          hip?: number | null
          id?: string
          neck?: number | null
          updated_at?: string
          updated_by?: string | null
          updated_role?: Database["public"]["Enums"]["app_role"] | null
          waist?: number | null
          weight?: number | null
        }
        Relationships: []
      }
      day_notes: {
        Row: {
          author_id: string
          author_role: Database["public"]["Enums"]["app_role"]
          body: string
          day_of_week: number
          id: string
          updated_at: string
          week_start: string
        }
        Insert: {
          author_id: string
          author_role: Database["public"]["Enums"]["app_role"]
          body?: string
          day_of_week: number
          id?: string
          updated_at?: string
          week_start: string
        }
        Update: {
          author_id?: string
          author_role?: Database["public"]["Enums"]["app_role"]
          body?: string
          day_of_week?: number
          id?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: []
      }
      food_comments: {
        Row: {
          author_id: string
          author_role: Database["public"]["Enums"]["app_role"]
          body: string
          created_at: string
          id: string
          updated_at: string
          week_food_id: string
        }
        Insert: {
          author_id: string
          author_role: Database["public"]["Enums"]["app_role"]
          body: string
          created_at?: string
          id?: string
          updated_at?: string
          week_food_id: string
        }
        Update: {
          author_id?: string
          author_role?: Database["public"]["Enums"]["app_role"]
          body?: string
          created_at?: string
          id?: string
          updated_at?: string
          week_food_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_comments_week_food_id_fkey"
            columns: ["week_food_id"]
            isOneToOne: false
            referencedRelation: "week_foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_completions: {
        Row: {
          completed: boolean
          completed_by: string | null
          id: string
          updated_at: string
          week_food_id: string
        }
        Insert: {
          completed?: boolean
          completed_by?: string | null
          id?: string
          updated_at?: string
          week_food_id: string
        }
        Update: {
          completed?: boolean
          completed_by?: string | null
          id?: string
          updated_at?: string
          week_food_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_completions_week_food_id_fkey"
            columns: ["week_food_id"]
            isOneToOne: true
            referencedRelation: "week_foods"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_template: {
        Row: {
          amount: number
          calories: number
          carbs: number
          created_at: string
          day_of_week: number
          fat: number
          id: string
          meal_type: Database["public"]["Enums"]["meal_type"]
          name: string
          position: number
          protein: number
          unit: string
          updated_at: string
        }
        Insert: {
          amount?: number
          calories?: number
          carbs?: number
          created_at?: string
          day_of_week: number
          fat?: number
          id?: string
          meal_type: Database["public"]["Enums"]["meal_type"]
          name: string
          position?: number
          protein?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          calories?: number
          carbs?: number
          created_at?: string
          day_of_week?: number
          fat?: number
          id?: string
          meal_type?: Database["public"]["Enums"]["meal_type"]
          name?: string
          position?: number
          protein?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      week_foods: {
        Row: {
          amount: number
          calories: number
          carbs: number
          created_at: string
          day_of_week: number
          fat: number
          id: string
          meal_type: Database["public"]["Enums"]["meal_type"]
          name: string
          position: number
          protein: number
          unit: string
          updated_at: string
          week_start: string
        }
        Insert: {
          amount?: number
          calories?: number
          carbs?: number
          created_at?: string
          day_of_week: number
          fat?: number
          id?: string
          meal_type: Database["public"]["Enums"]["meal_type"]
          name: string
          position?: number
          protein?: number
          unit?: string
          updated_at?: string
          week_start: string
        }
        Update: {
          amount?: number
          calories?: number
          carbs?: number
          created_at?: string
          day_of_week?: number
          fat?: number
          id?: string
          meal_type?: Database["public"]["Enums"]["meal_type"]
          name?: string
          position?: number
          protein?: number
          unit?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_role_name: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      ensure_week: { Args: { _week_start: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      save_week_as_template: {
        Args: { _week_start: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "coach" | "trainee"
      meal_type: "breakfast" | "snack1" | "lunch" | "snack2" | "dinner"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["coach", "trainee"],
      meal_type: ["breakfast", "snack1", "lunch", "snack2", "dinner"],
    },
  },
} as const
